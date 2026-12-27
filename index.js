// dsh-local-subagent host entry.
// Host-side companion for the "本机模型 / Local models" sidebar panel:
//   - same-origin HTTP API for llama-server status/progress/start/stop and the prompt whitelist
//   - for sessions using a local-* provider:
//       * restrict tool schemas for non-lean presets (avoids huge tool prompts on small models)
//       * filter plugin-injected <system-reminder> messages according to prompt-whitelist.json
//       * clear runtime contexts; when no preset-complete persona is active, use NEUTRAL_PROMPT
//       * for the local-chat preset: system prompt is completely empty (sections + contexts)
//   - every failure path is swallowed and logged to logs/host.log

import { appendFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import http from 'node:http'

export const name = 'dsh-local-subagent'

const ROOT = path.dirname(fileURLToPath(import.meta.url))
const API_ROUTE = '/dsh-local-subagent/api'
const LLAMA_PORT = 8080
const MAX_API_BODY = 8192

const V = 'v14'
const LOG = path.join(ROOT, 'logs', 'host.log')
const NEUTRAL_PROMPT = '你是运行在本机上的轻量对话助手。请直接、简洁地回答用户的问题，使用用户所用的语言；不要声称调用过任何工具。'
const PROMPT_WHITELIST_FILE = path.join(ROOT, 'prompt-whitelist.json')
// 本地模型「标准模式」里，那些会往对话里塞 <system-reminder> 的插件提示默认全禁。
// 这里只放白名单候选（source.kind -> 人类能看懂的来源）。用户勾中的 kind 才放行；
// '*' 表示兜底：未列出的来源也放行（等于不 ban 插件提示）。
const PROMPT_SOURCE_OPTIONS = [
  { kind: 'skill-catalog', label: '技能目录（dsh-tool-skill）' },
  { kind: 'agent-instructions', label: 'AGENTS.md 工作区指令' },
  { kind: 'working-directory-context', label: '工作目录提示' },
  { kind: 'time-context', label: '时间提示（dsh-time-context）' },
  { kind: 'cua-activity', label: '电脑操作动态（dsh-cua-windows）' },
  { kind: 'plan-mode', label: '计划模式提示' },
  { kind: 'goal', label: '目标轮次提示' },
  { kind: 'subagent-settled', label: '子代理完成通知' },
  { kind: 'schedule', label: '定时任务提示' },
  { kind: '*', label: '兜底：其它未列出的插件提示也放行' },
]
function readPromptWhitelist() {
  try {
    const j = JSON.parse(readFileSync(PROMPT_WHITELIST_FILE, 'utf8'))
    const arr = Array.isArray(j && j.allow) ? j.allow : []
    return arr.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim())
  } catch {
    return []
  }
}
function writePromptWhitelist(allow) {
  try {
    writeFileSync(PROMPT_WHITELIST_FILE, JSON.stringify({ allow: allow }, null, 2) + '\n', 'utf8')
    return true
  } catch (e) {
    log('whitelist write failed: ' + String((e && e.message) || e))
    return false
  }
}
const SKIP_PRESETS = new Set(['local-chat', 'local-lite', 'chat', 'minimal'])
// Tools that per-agent providers may attach AFTER agent/created (so allow: [] cannot mask them).
const EXTRA_DENY = ['cua_run_code']
const isLocalProvider = (p) => typeof p === 'string' && p.startsWith('local-')

function log(line) {
  try {
    mkdirSync(path.dirname(LOG), { recursive: true })
    appendFileSync(LOG, new Date().toISOString() + ' [' + V + '] ' + line + '\n')
  } catch {}
}

function isReminder(message) {
  try {
    const content = message && message.content
    if (!Array.isArray(content)) return false
    const texts = content.filter((b) => b && b.type === 'text').map((b) => b.text || '')
    if (texts.length === 0) return false
    return texts.join('\n').trimStart().startsWith('<system-reminder>')
  } catch {
    return false
  }
}

/* -------------------------------------------------------------------------- */
/* llama-server start / stop / status (called by the client panel)             */
/* -------------------------------------------------------------------------- */

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = ''
    req.on('data', (chunk) => {
      data += chunk
      if (data.length > MAX_API_BODY) {
        try { req.destroy() } catch {}
        reject(new Error('request body too large'))
      }
    })
    req.on('end', () => {
      if (!data.trim()) return resolve({})
      try { resolve(JSON.parse(data)) } catch { reject(new Error('invalid JSON body')) }
    })
    req.on('error', reject)
  })
}

function probeLlama(port) {
  return new Promise((resolve) => {
    let done = false
    const finish = (v) => { if (!done) { done = true; resolve(v) } }
    let req
    try {
      req = http.get({ host: '127.0.0.1', port: port, path: '/health', timeout: 1300 }, (res) => {
        res.resume()
        finish({ connected: true, status: res.statusCode || 0 })
      })
    } catch { finish({ connected: false, status: 0 }); return }
    req.on('timeout', () => { try { req.destroy() } catch {}; finish({ connected: false, status: 0 }) })
    req.on('error', () => finish({ connected: false, status: 0 }))
  })
}

function fetchServedModel(port) {
  return new Promise((resolve) => {
    let done = false
    const finish = (v) => { if (!done) { done = true; resolve(v) } }
    let req
    try {
      req = http.get({ host: '127.0.0.1', port: port, path: '/v1/models', timeout: 1300 }, (res) => {
        let data = ''
        res.setEncoding('utf8')
        res.on('data', (chunk) => { data += chunk; if (data.length > 65536) { try { req.destroy() } catch {} } })
        res.on('end', () => {
          try {
            const j = JSON.parse(data)
            const first = j && Array.isArray(j.data) ? j.data[0] : null
            finish(first && first.id ? String(first.id) : null)
          } catch { finish(null) }
        })
      })
    } catch { finish(null); return }
    req.on('timeout', () => { try { req.destroy() } catch {}; finish(null) })
    req.on('error', () => finish(null))
  })
}

// Prompt-processing ("prefill") progress from llama-server's /slots endpoint.
// While a slot is processing a task:
//   n_prompt_tokens            tokens the prompt currently consists of
//   n_prompt_tokens_processed  prompt tokens already evaluated
//   next_token[0].n_decoded    generated tokens so far (0 while still reading the prompt)
// A model can take minutes to read a very long prompt before it emits the first token, so this
// is the only live signal that exists during that silence.
function fetchSlots(port, timeoutMs) {
  return new Promise((resolve) => {
    let done = false
    const finish = (v) => { if (!done) { done = true; resolve(v) } }
    let req
    try {
      req = http.get({ host: '127.0.0.1', port: port, path: '/slots', timeout: timeoutMs || 900 }, (res) => {
        let data = ''
        res.setEncoding('utf8')
        res.on('data', (chunk) => { data += chunk; if (data.length > 524288) { try { req.destroy() } catch {}; finish(null) } })
        res.on('end', () => {
          try {
            if ((res.statusCode || 0) !== 200) return finish(null)
            const j = JSON.parse(data)
            const slots = Array.isArray(j) ? j : (Array.isArray(j && j.slots) ? j.slots : [])
            const act = slots.find((s) => s && s.is_processing) || null
            if (!act) { finish({ busy: false, active: null }); return }
            const nt = Array.isArray(act.next_token) ? (act.next_token[0] || {}) : (act.next_token || {})
            finish({
              busy: true,
              active: {
                id: Number(act.id) || 0,
                task: Number(act.id_task) || 0,
                prompt: Number(act.n_prompt_tokens) || 0,
                processed: Number(act.n_prompt_tokens_processed) || 0,
                cache: Number(act.n_prompt_tokens_cache) || 0,
                decoded: Number(nt.n_decoded) || 0,
                remain: Number(nt.n_remain) || 0,
                ctx: Number(act.n_ctx) || 0,
              },
            })
          } catch { finish(null) }
        })
        res.on('error', () => finish(null))
      })
    } catch { finish(null); return }
    req.on('timeout', () => { try { req.destroy() } catch {}; finish(null) })
    req.on('error', () => finish(null))
  })
}

function findPortPid(port) {
  return new Promise((resolve) => {
    try {
      execFile('netstat.exe', ['-ano', '-p', 'TCP'], { windowsHide: true, timeout: 5000, maxBuffer: 524288 }, (err, stdout) => {
        try {
          const lines = String(stdout || '').split(/\r?\n/);
          for (let i = 0; i < lines.length; i++) {
            const parts = lines[i].trim().split(/\s+/);
            if (parts.length < 5 || parts[0] !== 'TCP') continue;
            if (!parts[1].endsWith(':' + port)) continue;
            if (!parts[2].endsWith(':0')) continue;
            const n = parseInt(parts[parts.length - 1], 10);
            if (Number.isFinite(n) && n > 0) { resolve(n); return; }
          }
        } catch {}
        resolve(null);
      })
    } catch { resolve(null) }
  })
}

async function llamaStatus() {
  const p = await probeLlama(LLAMA_PORT)
  let pid = null
  try {
    const pidFile = path.join(ROOT, 'logs', 'llama-server.pid')
    if (existsSync(pidFile)) {
      const n = parseInt(String(readFileSync(pidFile, 'utf8')).trim(), 10)
      if (Number.isFinite(n) && n > 0) pid = n
    }
  } catch {}
  const state = p.connected ? (p.status === 200 ? 'running' : 'loading') : 'stopped'
  if (state !== 'stopped') {
    // The pid file can be stale (e.g. a llama-server started outside this panel). Trust the
    // process that actually owns the listening port.
    try { const actual = await findPortPid(LLAMA_PORT); if (actual) pid = actual } catch {}
  } else {
    pid = null
  }
  let served = null
  if (state === 'running') { try { served = await fetchServedModel(LLAMA_PORT) } catch {} }
  return { state: state, port: LLAMA_PORT, pid: pid, model: served }
}

function runScript(script, timeoutMs) {
  return new Promise((resolve) => {
    try {
      execFile('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(ROOT, script)], { cwd: ROOT, timeout: timeoutMs || 20000, windowsHide: true }, (err, stdout, stderr) => {
        const code = err ? (typeof err.code === 'number' ? err.code : 1) : 0
        resolve({ code: code, stdout: String(stdout || ''), stderr: String(stderr || ''), error: err ? String(err.message || err) : '' })
      })
    } catch (e) {
      resolve({ code: 1, stdout: '', stderr: '', error: String((e && e.message) || e) })
    }
  })
}

function startLlamaDetached(modelPath, ctx) {
  try {
    // Fire and forget: the script waits up to 150 s for /health 200; its output is logged when it ends.
    execFile('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(ROOT, 'start-llama.ps1'), '-ModelPath', modelPath, '-Ctx', String(ctx)], { cwd: ROOT, timeout: 180000, windowsHide: true, maxBuffer: 262144 }, (err, stdout, stderr) => {
      const code = err ? (typeof err.code === 'number' ? err.code : 1) : 0
      log('start-llama script finished code ' + code + ' out=' + String(stdout || '').trim().slice(0, 300) + ' err=' + String(stderr || '').trim().slice(0, 300) + (err && err.killed ? ' [killed]' : ''))
    })
    log('start-llama script launched model=' + modelPath + ' ctx=' + ctx)
  } catch (e) {
    log('start-llama launch failed: ' + String((e && e.stack) || e))
  }
}

async function handleApi(req, res) {
  const send = (status, payload) => {
    try {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify(payload))
    } catch {}
  }
  // Same-origin only, same rule as dsh-tokenbank's route.
  const origin = req && req.headers ? req.headers.origin : undefined
  if (typeof origin === 'string' && origin !== '') {
    let sameOrigin = false
    try { sameOrigin = new URL(origin).host === req.headers.host } catch { sameOrigin = false }
    if (!sameOrigin) { send(403, { ok: false, error: 'cross-origin request refused' }); return }
  }
  if (req.method !== 'POST') { send(200, { ok: true, service: 'dsh-local-subagent', route: API_ROUTE }); return }
  let body
  try { body = await readBody(req) } catch (e) { send(200, { ok: false, error: String((e && e.message) || e) }); return }
  const action = body && body.action
  try {
    if (action === 'llama-status') {
      send(200, Object.assign({ ok: true }, await llamaStatus()))
      return
    }
    if (action === 'llama-progress') {
      const p = await probeLlama(LLAMA_PORT)
      const state = p.connected ? (p.status === 200 ? 'running' : 'loading') : 'stopped'
      let progress = { busy: false, active: null }
      if (state === 'running') {
        try { const r = await fetchSlots(LLAMA_PORT, 900); if (r) progress = r } catch {}
      }
      send(200, { ok: true, state: state, busy: !!progress.busy, active: progress.active })
      return
    }
    if (action === 'llama-start') {
      const before = await llamaStatus()
      if (before.state !== 'stopped') {
        send(200, Object.assign({ ok: true, started: false }, before))
        return
      }
      const modelPath = typeof body.modelPath === 'string' ? body.modelPath.trim() : ''
      if (!modelPath) {
        send(200, { ok: false, error: '缺少 modelPath：请点已保存模型旁边的「一键启动」（模型 ID 需要是 GGUF 文件的完整路径）。' })
        return
      }
      let isFile = false
      try { isFile = existsSync(modelPath) && statSync(modelPath).isFile() } catch { isFile = false }
      if (!isFile) {
        send(200, { ok: false, error: '找不到模型文件：' + modelPath + '。模型 ID 必须是本机模型文件的完整路径（例如 D:\\models\\xxx.gguf）。' })
        return
      }
      let ctx = Math.round(Number(body.ctx))
      if (!Number.isFinite(ctx) || ctx <= 0) ctx = 8192
      // DSH 的 pi-ai 适配器会预留 4096 个安全 token；ctx 太小会把 max_tokens 压成 1（回答只有一两个 token 就被截断）。
      if (ctx < 8192) ctx = 8192
      startLlamaDetached(modelPath, ctx)
      log('api llama-start requested model=' + modelPath + ' ctx=' + ctx)
      send(200, { ok: true, started: true, state: 'loading', port: LLAMA_PORT, pid: before.pid, model: modelPath })
      return
    }
    if (action === 'llama-stop') {
      const r = await runScript('stop-llama.ps1', 20000)
      log('api llama-stop -> code ' + r.code + ' ' + r.stdout.trim().slice(0, 160))
      let st = await llamaStatus()
      for (let i = 0; i < 20 && st.state !== 'stopped'; i += 1) {
        await new Promise((ok) => setTimeout(ok, 250))
        st = await llamaStatus()
      }
      send(200, Object.assign({ ok: r.code === 0, exited: r.code === 0, output: (r.stdout || '').trim(), error: r.code === 0 ? undefined : (r.error || r.stderr || 'stop script failed') }, st))
      return
    }
    if (action === 'prompt-whitelist-get') {
      send(200, { ok: true, allow: readPromptWhitelist(), options: PROMPT_SOURCE_OPTIONS })
      return
    }
    if (action === 'prompt-whitelist-set') {
      const allow = Array.isArray(body.allow) ? body.allow.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim().slice(0, 80)) : []
      const uniq = Array.from(new Set(allow))
      if (!writePromptWhitelist(uniq)) { send(200, { ok: false, error: '写入 prompt-whitelist.json 失败' }); return }
      log('api prompt-whitelist-set allow=' + JSON.stringify(uniq))
      send(200, { ok: true, allow: uniq })
      return
    }
    send(200, { ok: false, error: 'unknown action: ' + String(action) })
  } catch (e) {
    send(200, { ok: false, error: String((e && e.message) || e) })
  }
}

try { log('index.js module evaluated') } catch {}

const leanAgents = new WeakSet()
const assembledLogged = new WeakSet()
const restrictedAgents = new WeakSet()

export function apply(ctx) {
  log('apply() called')

  // Same-origin HTTP route used by the 本机模型 / Local models panel.
  try {
    ctx.inject(['webServer'], (child) => {
      try {
        child.effect(() => child.webServer.register({
          kind: 'exact',
          path: API_ROUTE,
          handler: (req, res) => handleApi(req, res),
        }), 'dsh-local-subagent: llama service api')
        log('webServer route registered: ' + API_ROUTE)
      } catch (e) {
        log('webServer register failed: ' + String((e && e.stack) || e))
      }
    })
  } catch (e) {
    log('webServer inject failed: ' + String((e && e.stack) || e))
  }

  // Non-lean presets (e.g. standard) keep their normal plugins and tools; only the system-prompt
  // assembly below is replaced for local-* models. Reminder filtering is done in the pre-step hook.

  // system-prompt/assemble waterfall: keep the prompt of every local-* model tiny.
  // We never register a complete section ourselves (that would collide with a preset's
  // complete persona). Instead we slim the assembled presentation:
  //   - contexts: []  -> removes the big runtime-context block (and env facts)
  //   - when no complete section is active: sections = [our one-line persona]
  //     (when one is active, the registry restores it as the sole section after us)
  try {
    ctx.on('system-prompt/assemble', async (assembly, context, next) => {
      const out = await next()
      try {
        const sel = context && context.modelSelection
        const provider = sel && sel.provider
        if (!isLocalProvider(provider)) return out
        // local-chat (本地轻聊) sends no system prompt at all: sections and contexts are cleared,
        // so the model only receives the conversation messages themselves.
        const agentRef = context && context.agent
        let presetId
        try { presetId = agentRef ? ctx.get('agentPresets')?.composedPreset(agentRef.ctx) : undefined } catch {}
        if (presetId === 'local-chat') {
          const who0 = agentRef || (context && context.session) || null
          if (who0 && !assembledLogged.has(who0)) {
            assembledLogged.add(who0)
            log('assemble ban system prompt (local-chat) provider=' + provider + ' model=' + (sel && sel.model) + ' sections ' + (Array.isArray(out && out.sections) ? out.sections.length : 0) + ' -> 0')
          }
          return Object.assign({}, out, { sections: [], contexts: [] })
        }
        const sections = Array.isArray(out && out.sections) ? out.sections : []
        const completeNames = sections.filter((s) => s && s.complete === true).map((s) => s.name)
        const nextOut = Object.assign({}, out, { contexts: [] })
        if (completeNames.length === 0) {
          nextOut.sections = [{ name: 'local-lean:persona', order: 0, text: NEUTRAL_PROMPT, interpolate: false }]
        }
        const who = (context && context.agent) || (context && context.session) || null
        if (who && !assembledLogged.has(who)) {
          assembledLogged.add(who)
          log('assemble slim provider=' + provider + ' model=' + (sel && sel.model) + ' sections ' + sections.length + ' -> ' + nextOut.sections.length + ' complete=' + JSON.stringify(completeNames) + ' contexts ' + (out.contexts ? out.contexts.length : 0) + ' -> 0')
        }
        return nextOut
      } catch (e) {
        log('assemble slim error: ' + String((e && e.stack) || e))
        return out
      }
    })
  } catch (e) {
    log('ctx.on(system-prompt/assemble) failed: ' + String((e && e.stack) || e))
  }

  // For local-* providers, drop plugin-injected <system-reminder> messages (skill catalog,
  // AGENTS.md instructions, time, working directory, CUA activity, ...) except the source.kind
  // values listed in prompt-whitelist.json.
  // 用 prepend:true 让本监听器排到最外层：调用 next() 拿到所有插件加完消息后的最终 decision，
  // 再过滤 —— 否则外层插件在我们返回之后才追加提醒，过滤等于白做。
  try {
    ctx.on('agent/pre-step', async (payload, next) => {
      const decision = await next()
      try {
        const sel = payload && payload.modelSelection
        const provider = sel && sel.provider
        if (!isLocalProvider(provider)) return decision
        // Standard-mode local models get no tool schemas: full tool definitions are tens of thousands
        // of tokens and can make small-model prefill exceed the adapter timeout. Local models in
        // local-chat / local-lite / chat / minimal presets keep whatever their preset declares.
        try {
          const ag = payload && payload.agent
          if (ag && !restrictedAgents.has(ag) && ag.ctx && ag.ctx.tools && typeof ag.ctx.tools.restrict === 'function') {
            let pid
            try { pid = ctx.get('agentPresets')?.composedPreset(ag.ctx) } catch {}
            if (!SKIP_PRESETS.has(pid)) {
              ag.ctx.tools.restrict({ allow: [], deny: EXTRA_DENY })
              restrictedAgents.add(ag)
              log('tools restricted allow=[] provider=' + provider + ' preset=' + pid + ' step=' + (payload && payload.step))
            }
          }
        } catch (e) {
          log('tools restrict error: ' + String((e && e.stack) || e))
        }
        if (!decision || decision.kind === 'reject' || !Array.isArray(decision.messages)) return decision
        const allow = new Set(readPromptWhitelist())
        const allowAll = allow.has('*')
        const kept = []
        const removedKinds = {}
        for (let i = 0; i < decision.messages.length; i += 1) {
          const m = decision.messages[i]
          if (!isReminder(m)) { kept.push(m); continue }
          const kind = m && m.source && m.source.kind ? String(m.source.kind) : '(none)'
          if (allowAll || allow.has(kind)) kept.push(m)
          else removedKinds[kind] = (removedKinds[kind] || 0) + 1
        }
        if (kept.length === decision.messages.length) return decision
        log('pre-step ban plugin prompts provider=' + provider + ' step=' + (payload && payload.step) + ' removed=' + JSON.stringify(removedKinds) + ' kept=' + kept.length + ' allow=' + JSON.stringify(Array.from(allow)))
        return Object.assign({}, decision, { messages: kept })
      } catch (e) {
        log('pre-step filter error: ' + String((e && e.stack) || e))
        return decision
      }
    }, { prepend: true })
  } catch (e) {
    log('ctx.on(agent/pre-step) failed: ' + String((e && e.stack) || e))
  }

  try {
    ctx.on('agent/created', (payload) => {
      try {
        const agent = payload && payload.agent
        const src = payload && payload.source
        log('event agent/created id=' + (agent && agent.id) + ' source=' + src)
        // Restrict tool schemas for local-provider agents in non-lean presets.
        let provider
        try {
          provider = agent && agent.model && typeof agent.model.current === 'function' ? (agent.model.current() || {}).provider : undefined
        } catch {}
        if (agent && isLocalProvider(provider) && !restrictedAgents.has(agent)) {
          let presetId
          try { presetId = ctx.get('agentPresets')?.composedPreset(agent.ctx) } catch {}
          if (!SKIP_PRESETS.has(presetId)) {
            agent.ctx.tools.restrict({ allow: [], deny: EXTRA_DENY })
            restrictedAgents.add(agent)
            log('tools restricted allow=[] provider=' + provider + ' preset=' + presetId + ' source=' + src)
          }
        }
      } catch (e) {
        log('event handler error: ' + String((e && e.stack) || e))
      }
    })
  } catch (e) {
    log('ctx.on(agent/created) failed: ' + String((e && e.stack) || e))
  }
}

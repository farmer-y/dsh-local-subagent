/**
 * dsh-local-subagent — Web client half.
 *
 * Adds a sidebar button "本机模型" (sidebar.panellist) and a main panel (main key
 * "local-models") listing local OpenAI-compatible providers and letting the user
 * add / remove one (display name, base URL, model ids, context window, API key).
 *
 * The model list is the same settings namespace the Models page uses:
 *   settings namespace `llm-pi-ai` → value.providers.<route>
 * plus a credential reference `apiKeyEnv` (placeholder key for keyless local
 * servers). Nothing touches the config editor or the profile files directly;
 * the host's settings/credentials Remote namespaces persist the change.
 */
window.__ModuleLoader__.load({
  id: 'dsh-local-subagent',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useState, useEffect, useCallback, useRef } = React;

    const NS = 'llm-pi-ai';
    const INHERIT = 'inherit';
    const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

    const CSS = `
.dshlm-btn{appearance:none;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);border-radius:8px;padding:7px 14px;font-size:13px;line-height:1.4;cursor:pointer;font-family:inherit;white-space:nowrap;transition:filter .12s ease}
.dshlm-btn:hover:not(:disabled){filter:brightness(1.1)}
.dshlm-btn:disabled{opacity:.45;cursor:default}
.dshlm-btn-primary{background:var(--dsw-alias-label-primary);border-color:transparent;color:var(--dsw-alias-bg-base);font-weight:600;padding:8px 20px}
.dshlm-btn-danger{color:var(--dsw-alias-state-error-primary)}
.dshlm-btn-ghost{background:transparent;border-color:transparent;color:var(--dsw-alias-label-secondary);padding:4px 8px}
.dshlm-btn-ghost:hover:not(:disabled){color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-2);filter:none}
.dshlm-btn-on{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary);background:color-mix(in srgb, var(--dsw-alias-brand-primary) 16%, transparent);font-weight:600}
.dshlm-input{box-sizing:border-box;width:100%;background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l2);border-radius:8px;padding:8px 10px;font-size:13px;line-height:1.45;color:var(--dsw-alias-label-primary);font-family:inherit;outline:none}
.dshlm-input:focus{border-color:var(--dsw-alias-brand-primary);box-shadow:0 0 0 2px color-mix(in srgb, var(--dsw-alias-brand-primary) 22%, transparent)}
.dshlm-input::placeholder{color:var(--dsw-alias-state-idle-primary);opacity:.8}
.dshlm-chip{display:inline-flex;align-items:center;gap:6px;font-size:12px;line-height:1.5;padding:2px 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:6px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);max-width:100%;word-break:break-all}
.dshlm-chip-muted{color:var(--dsw-alias-label-secondary);background:transparent}
.dshlm-dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--dsw-alias-state-idle-primary);flex:none}
.dshlm-dot-on{background:var(--dsw-alias-state-success-primary)}
.dshlm-dot-busy{background:var(--dsw-alias-state-warn-primary)}
.dshlm-prog{position:relative;box-sizing:border-box;width:100%;margin:0 0 10px;padding:10px 16px 13px;border:1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 28%, var(--dsw-alias-border-l2));border-radius:16px;background:linear-gradient(135deg, color-mix(in srgb, var(--dsw-alias-brand-primary) 13%, var(--dsw-alias-bg-layer-2)) 0%, var(--dsw-alias-bg-layer-2) 48%, color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, var(--dsw-alias-bg-layer-2)) 100%);color:var(--dsw-alias-label-secondary);font-size:12.5px;line-height:1.5;user-select:none;overflow:hidden;box-shadow:0 12px 30px -20px color-mix(in srgb, var(--dsw-alias-brand-primary) 75%, transparent)}
.dshlm-prog::before{content:"";position:absolute;inset:0;pointer-events:none;background:radial-gradient(120% 150% at 0% 0%, color-mix(in srgb, var(--dsw-alias-brand-primary) 22%, transparent), transparent 46%);opacity:.85}
.dshlm-prog[data-dshlm-progress="answering"]{--dshlm-accent:var(--dsw-alias-state-success-primary)}
.dshlm-prog[data-dshlm-progress="waiting"]{--dshlm-accent:var(--dsw-alias-label-secondary)}
.dshlm-prog[data-dshlm-progress="reasoning"]{--dshlm-accent:var(--dsw-alias-brand-primary)}
.dshlm-prog[data-dshlm-progress="prompt"]{--dshlm-accent:var(--dsw-alias-state-warn-primary)}
.dshlm-prog-main{position:relative;display:flex;align-items:center;gap:12px;min-width:0}
.dshlm-prog-orb{position:relative;width:32px;height:32px;flex:none;border-radius:50%;display:grid;place-items:center;background:color-mix(in srgb, var(--dshlm-accent, var(--dsw-alias-brand-primary)) 15%, transparent)}
.dshlm-prog-orb::before{content:"";position:absolute;inset:0;border-radius:50%;padding:2px;background:conic-gradient(from 0deg, transparent 0deg, var(--dshlm-accent, var(--dsw-alias-brand-primary)) 150deg, transparent 310deg);-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;animation:dshlm-spin 1.6s linear infinite}
.dshlm-prog-orb-core{width:9px;height:9px;border-radius:50%;background:var(--dshlm-accent, var(--dsw-alias-brand-primary));animation:dshlm-pulse 1.25s ease-in-out infinite;box-shadow:0 0 10px 2px color-mix(in srgb, var(--dshlm-accent, var(--dsw-alias-brand-primary)) 60%, transparent)}
.dshlm-prog-text{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px}
.dshlm-prog-topline{display:flex;align-items:baseline;gap:9px;min-width:0;flex-wrap:wrap}
.dshlm-prog-title{font-size:10.5px;font-weight:700;letter-spacing:.14em;color:var(--dsw-alias-brand-primary);opacity:.85;white-space:nowrap}
.dshlm-prog-head{color:var(--dsw-alias-label-primary);font-weight:600;font-size:13.5px;white-space:nowrap}
.dshlm-prog-detail{color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:12px}
.dshlm-prog-idle{opacity:.72}
.dshlm-prog-time{display:flex;flex-direction:column;align-items:flex-end;flex:none;line-height:1.25}
.dshlm-prog-time-label{font-size:10px;letter-spacing:.08em;color:var(--dsw-alias-label-secondary);opacity:.8}
.dshlm-prog-time-value{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:16px;font-weight:650;color:var(--dsw-alias-label-primary);font-variant-numeric:tabular-nums}
.dshlm-prog-track{position:relative;height:5px;margin-top:10px;border-radius:999px;overflow:hidden;background:color-mix(in srgb, var(--dsw-alias-brand-primary) 13%, transparent)}
.dshlm-prog-fill{position:absolute;left:0;top:0;bottom:0;border-radius:999px;background:linear-gradient(90deg,color-mix(in srgb,var(--dshlm-accent,var(--dsw-alias-brand-primary)) 55%,transparent),var(--dshlm-accent,var(--dsw-alias-brand-primary)));box-shadow:0 0 12px color-mix(in srgb,var(--dshlm-accent,var(--dsw-alias-brand-primary)) 55%,transparent);transition:width .3s ease}
.dshlm-prog-sweep{position:absolute;inset:0;background:linear-gradient(90deg, transparent 0%, color-mix(in srgb, var(--dsw-alias-brand-primary) 32%, transparent) 24%, var(--dsw-alias-brand-primary) 52%, color-mix(in srgb, var(--dsw-alias-brand-primary) 50%, white) 62%, var(--dsw-alias-brand-primary) 72%, transparent 100%);background-size:220% 100%;animation:dshlm-flow 1.5s linear infinite}
.dshlm-prog[data-dshlm-progress="answering"] .dshlm-prog-sweep{background:linear-gradient(90deg, transparent 0%, color-mix(in srgb, var(--dsw-alias-state-success-primary) 30%, transparent) 24%, var(--dsw-alias-state-success-primary) 55%, transparent 100%);background-size:220% 100%}
.dshlm-prog[data-dshlm-progress="waiting"] .dshlm-prog-sweep{opacity:.55}
.dshlm-prog[data-dshlm-progress="prompt"] .dshlm-prog-sweep{opacity:.32}
@keyframes dshlm-spin{to{transform:rotate(360deg)}}
@keyframes dshlm-pulse{0%,100%{opacity:.35;transform:scale(.78)}50%{opacity:1;transform:scale(1)}}
@keyframes dshlm-flow{0%{background-position:120% 0}100%{background-position:-120% 0}}
`;

    // The progress dock lives in the conversation, NOT in the 本机模型 panel page, so its
    // styles must be attached to <head> once when the plugin is applied. (Previously the
    // <style> node was only rendered inside LocalModelsPanel -> the dock showed up as raw
    // unstyled text whenever the panel had not been opened.)
    function ensureStyles() {
      try {
        if (typeof document === 'undefined' || !document.head) return;
        var el = document.getElementById('dsh-local-subagent-style');
        if (!el) {
          el = document.createElement('style');
          el.id = 'dsh-local-subagent-style';
          document.head.appendChild(el);
        }
        if (el.textContent !== CSS) el.textContent = CSS;
      } catch (e) {}
    }

    /* ------------------------------------------------------------------ */
    /* helpers                                                             */
    /* ------------------------------------------------------------------ */

    function isLocalURL(url) {
      try {
        const u = new URL(String(url || ''));
        const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
        if (!host) return false;
        if (host === 'localhost' || host === 'localhost.localdomain' || host === 'host.docker.internal') return true;
        if (host.endsWith('.localhost') || host.endsWith('.local')) return true;
        if (host === '::1' || host === '0.0.0.0') return true;
        if (/^127\./.test(host)) return true;
        if (/^10\./.test(host) || /^192\.168\./.test(host)) return true;
        if (/^172\.(1[6-9]|2\d|3[01])\./.test(host)) return true;
        return false;
      } catch (e) {
        return false;
      }
    }

    // This plugin only supports OpenAI-compatible local models. Anthropic / Claude endpoints,
    // the anthropic-messages protocol and Claude model ids are explicitly unsupported.
    function isAnthropicText(value) {
      return /anthropic|claude/i.test(String(value || ''));
    }
    function isAnthropicProvider(p) {
      if (!p) return false;
      if (isAnthropicText(p.api) || isAnthropicText(p.baseURL)) return true;
      return (Array.isArray(p.models) ? p.models : []).some(function (m) { return m && isAnthropicText(m.id); });
    }
    function slugify(s) {
      return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32);
    }

    function uniqueRoute(base, existing) {
      let route = base || 'local-model';
      if (!existing[route]) return route;
      let i = 2;
      while (existing[route + '-' + i]) i += 1;
      return route + '-' + i;
    }

    function apiKeyRef(route) {
      return String(route).toUpperCase().replace(/[^A-Z0-9]+/g, '_') + '_API_KEY';
    }

    function errorText(e) {
      if (e === null || e === undefined) return '未知错误';
      if (typeof e === 'string') return e;
      return String(e.message || e);
    }

    const LLAMA_API = '/dsh-local-subagent/api';

    async function llamaApi(action, extra) {
      const payload = Object.assign({ action: action }, extra || {});
      const r = await fetch(LLAMA_API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify(payload) });
      let j = null;
      try { j = await r.json(); } catch (e) { j = null; }
      if (!r.ok) throw new Error('HTTP ' + r.status + ((j && j.error) ? ' ' + j.error : ''));
      if (!j || j.ok === false) throw new Error((j && j.error) || '请求失败');
      return j;
    }

    async function readNamespace(remote) {
      const raw = await remote.settings.describe();
      const d = raw && raw.ok === true && raw.value ? raw.value : raw;
      const list = Array.isArray(d && d.namespaces) ? d.namespaces : [];
      const view = list.find(function (v) { return v && v.ns === NS; });
      const providers = (view && view.value && typeof view.value.providers === 'object' && view.value.providers) || {};
      return {
        providers: providers,
        revision: view && typeof view.revision === 'number' ? view.revision : undefined,
        found: Boolean(view),
      };
    }

    /* ------------------------------------------------------------------ */
    /* local model server discovery (runs in the renderer, read-only)      */
    /* ------------------------------------------------------------------ */

    const SCAN_PORTS = [11434, 1234, 1337, 5000, 5001, 8000, 8001, 8002, 8003, 8004, 8005, 8006, 8007, 8008, 8009, 8010,
      8080, 8081, 8082, 8083, 8084, 8085, 8086, 8087, 8088, 8089, 8090, 8091, 8092, 8093, 8094, 8095, 8096, 8097, 8098, 8099,
      9997, 18080];

    function prettyModelName(id) {
      const s = String(id || '').split(/[\\/]/).pop() || '';
      return s.replace(/\.(gguf|safetensors|bin)$/i, '');
    }

    function normBase(u) {
      return String(u || '').trim().replace(/\/+$/, '').toLowerCase();
    }

    // Providers whose baseURL is the managed llama-server endpoint (127.0.0.1:8080).
    function isManagedLlamaBase(url) {
      try {
        const u = new URL(String(url || ''));
        const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
        if (!(host === '127.0.0.1' || host === 'localhost' || host === '::1' || host === '0.0.0.0')) return false;
        return String(u.port || '') === '8080';
      } catch (e) { return false; }
    }

    // llama-server needs the model file path (llama.cpp reports data[].id as the full path).
    function isStartableModel(p, m) {
      return Boolean(p && m && typeof m.id === 'string' && /\.(gguf|safetensors|bin)$/i.test(m.id) && isManagedLlamaBase(p.baseURL));
    }

    /* ------------------------------------------------------------------ */
    /* thinking levels (DSH llm-pi-ai profile → reasoningEfforts)           */
    /* ------------------------------------------------------------------ */

    const THINK_LEVELS = [
      { id: 'off', label: '关' },
      { id: 'low', label: '低' },
      { id: 'medium', label: '中' },
      { id: 'high', label: '高' },
      { id: 'max', label: '最高' },
    ];

    function modelThinkLevels(m) {
      const eff = m && m.reasoningEfforts;
      if (!eff || typeof eff !== 'object') return [];
      return THINK_LEVELS.filter(function (lv) { return Object.prototype.hasOwnProperty.call(eff, lv.id); }).map(function (lv) { return lv.id; });
    }

    function modelHasThinking(m) {
      return modelThinkLevels(m).some(function (id) { return id !== 'off'; });
    }

    function defaultThinkLevel(levels) {
      const nonOff = levels.filter(function (x) { return x !== 'off'; });
      if (!nonOff.length) return null;
      if (nonOff.indexOf('high') >= 0) return 'high';
      if (nonOff.indexOf('medium') >= 0) return 'medium';
      if (nonOff.indexOf('low') >= 0) return 'low';
      return nonOff[0];
    }

    function thinkLabel(levels) {
      return levels.map(function (id) {
        const lv = THINK_LEVELS.filter(function (x) { return x.id === id; })[0];
        return lv ? lv.label : id;
      }).join(' / ');
    }

    // DSH's llm-pi-ai profile fields that make the composer show an Effort row for a model:
    // reasoningEfforts maps level → wire spelling (off is null); compat.thinkingFormat makes
    // pi-ai send chat_template_kwargs.enable_thinking (llama.cpp + Qwen templates).
    // Only "off" selected, or nothing selected, means a non-thinking model.
    function applyThinkToEntry(entry, levels) {
      const nonOff = levels.filter(function (x) { return x !== 'off'; });
      if (!nonOff.length) {
        delete entry.reasoningEfforts;
        if (entry.compat) {
          delete entry.compat.thinkingFormat;
          if (Object.keys(entry.compat).length === 0) delete entry.compat;
        }
        return false;
      }
      const eff = {};
      THINK_LEVELS.forEach(function (lv) { if (levels.indexOf(lv.id) >= 0) eff[lv.id] = lv.id === 'off' ? null : lv.id; });
      entry.reasoningEfforts = eff;
      entry.compat = Object.assign({}, entry.compat || {}, { thinkingFormat: 'qwen-chat-template' });
      return true;
    }

    async function fetchJSON(url, timeoutMs) {
      const ctrl = new AbortController();
      const timer = setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, timeoutMs || 800);
      try {
        const res = await fetch(url, { method: 'GET', signal: ctrl.signal, cache: 'no-store' });
        if (!res.ok) return null;
        return await res.json();
      } catch (e) {
        return null;
      } finally {
        clearTimeout(timer);
      }
    }

    async function probePort(port) {
      const origin = 'http://127.0.0.1:' + port;
      const mv = await fetchJSON(origin + '/v1/models', 800);
      if (!mv || !Array.isArray(mv.data) || mv.data.length === 0) return null;
      const entries = mv.data.map(function (raw) { return { id: String((raw && raw.id) || ''), raw: raw || {} }; })
        .filter(function (e) { return e.id; });
      if (!entries.length) return null;
      let kind = 'OpenAI 兼容';
      const hasLlama = entries.some(function (e) {
        const meta = e.raw.meta;
        return e.raw.owned_by === 'llamacpp' || (meta && (meta.n_ctx || meta.n_ctx_train));
      });
      const hasVllm = entries.some(function (e) { return Number(e.raw.max_model_len) > 0; });
      if (hasLlama) kind = 'llama.cpp';
      else if (hasVllm) kind = 'vLLM';
      let models = entries.map(function (e) {
        const meta = e.raw && e.raw.meta;
        const ctx = Number(e.raw && e.raw.max_model_len) || Number(meta && (meta.n_ctx || meta.n_ctx_train)) || 0;
        return { id: e.id, label: prettyModelName(e.id), contextWindow: ctx };
      });
      // Ollama: /api/ps lists the models that are actually loaded ("open") right now.
      const ps = await fetchJSON(origin + '/api/ps', 700);
      if (ps && Array.isArray(ps.models)) {
        kind = 'Ollama';
        const running = ps.models.filter(function (m) { return m && (m.name || m.model); });
        if (running.length) {
          models = running.map(function (m) {
            const id = String(m.name || m.model);
            return { id: id, label: id, contextWindow: Number(m.context_length) || 0 };
          });
        }
      }
      // LM Studio exposes per-model context length and loaded state on its v0 REST API.
      if (kind === 'OpenAI 兼容') {
        const lm = await fetchJSON(origin + '/api/v0/models', 700);
        if (lm && Array.isArray(lm.data)) {
          kind = 'LM Studio';
          const loaded = lm.data.filter(function (m) {
            return m && (m.state === 'loaded' || (Array.isArray(m.loaded_instances) && m.loaded_instances.length > 0));
          });
          const use = loaded.length ? loaded : lm.data;
          const mapped = use.map(function (m) {
            const id = String((m && m.id) || '');
            return { id: id, label: id, contextWindow: Number(m && m.max_context_length) || 0 };
          }).filter(function (m) { return m.id; });
          if (mapped.length) models = mapped;
        }
      }
      models = models.filter(function (m) { return m && m.id && !isAnthropicText(m.id); });
      if (!models.length) return null;
      return { origin: origin, baseURL: origin + '/v1', port: port, kind: kind, models: models };
    }

    async function scanLocalServers() {
      const results = await Promise.all(SCAN_PORTS.map(function (p) { return probePort(p); }));
      return results.filter(Boolean);
    }

    /* ------------------------------------------------------------------ */
    /* tiny presentational pieces                                          */
    /* ------------------------------------------------------------------ */

    function LocalModelsIcon(props) {
      const size = (props && props.size) || 16;
      return h(
        'svg',
        {
          width: size, height: size, viewBox: '0 0 16 16', fill: 'none',
          stroke: 'currentColor', strokeWidth: 1.25, strokeLinecap: 'round', strokeLinejoin: 'round',
          'aria-hidden': true,
        },
        h('rect', { x: 3.6, y: 3.6, width: 8.8, height: 8.8, rx: 1.7 }),
        h('rect', { x: 6.35, y: 6.35, width: 3.3, height: 3.3, rx: 0.7 }),
        h('path', { d: 'M6 3.6V2M10 3.6V2M6 14v-1.6M10 14v-1.6M3.6 6H2M3.6 10H2M14 6h-1.6M14 10h-1.6' })
      );
    }

    function Field(props) {
      return h(
        'div',
        { style: Object.assign({ minWidth: 0 }, props.style || {}) },
        h(
          'div',
          { style: { fontSize: 12, fontWeight: 500, color: 'var(--dsw-alias-label-secondary)', marginBottom: 6, display: 'flex', gap: 4 } },
          h('span', null, props.label),
          props.optional ? h('span', { style: { opacity: 0.65, fontWeight: 400 } }, '（可选）') : null
        ),
        props.children,
        props.hint
          ? h('div', { style: { fontSize: 11, lineHeight: 1.5, color: 'var(--dsw-alias-label-secondary)', marginTop: 5, opacity: 0.9 } }, props.hint)
          : null
      );
    }

    function Notice(props) {
      const n = props.notice;
      if (!n) return null;
      const ok = n.kind === 'ok';
      return h(
        'div',
        {
          role: ok ? 'status' : 'alert',
          style: {
            margin: '0 0 16px', padding: '10px 14px', borderRadius: 10, fontSize: 13, lineHeight: 1.55,
            color: ok ? 'var(--dsw-alias-state-success-primary)' : 'var(--dsw-alias-state-error-primary)',
            background: 'var(--dsw-alias-bg-layer-1)',
            border: '1px solid ' + (ok ? 'var(--dsw-alias-state-success-primary)' : 'var(--dsw-alias-state-error-primary)'),
            whiteSpace: 'pre-wrap', wordBreak: 'break-word',
          },
        },
        n.text
      );
    }

    /* ------------------------------------------------------------------ */
    /* live inference progress dock (conversation.input.dock)              */
    /* ------------------------------------------------------------------ */

    function createInferenceProgressDock(ctx) {
      function fmtElapsed(ms) {
        var sec = Math.max(0, ms) / 1000;
        if (sec < 60) return sec.toFixed(1) + ' 秒';
        var m = Math.floor(sec / 60);
        var s = Math.floor(sec % 60);
        return m + ' 分 ' + (s < 10 ? '0' + s : s) + ' 秒';
      }

      return function InferenceProgressDock(props) {
        var sid = props && props.sessionId ? props.sessionId : '';
        var viewState = useState(null);
        var view = viewState[0];
        var setView = viewState[1];

        useEffect(function () {
          if (!sid) { setView(null); return undefined; }
          var disposed = false;
          var binding = null;
          var stops = [];
          var timer = null;
          var stats = { tstart: 0, rMax: 0, aMax: 0, rFirst: 0, aFirst: 0 };
          // 提示词预填充（prompt processing）进度：来自宿主转发的 llama-server /slots。
          var pr = { active: false, updated: 0, prompt: 0, processed: 0, cache: 0, decoded: 0, speed: 0, prevP: 0, prevAt: 0, lastPoll: 0, inFlight: false };

          function getBinding() {
            try { return ctx.sessions && ctx.sessions.binding ? ctx.sessions.binding(sid) : null; } catch (e) { return null; }
          }
          function attach() {
            if (!binding) return;
            try { stops.push(binding.session.subscribe(tick)); } catch (e) {}
            try { stops.push(binding.eventSource.subscribe(tick)); } catch (e) {}
          }
          function resetStats() { stats.tstart = 0; stats.rMax = 0; stats.aMax = 0; stats.rFirst = 0; stats.aFirst = 0; pr.active = false; pr.speed = 0; pr.prompt = 0; pr.processed = 0; pr.cache = 0; pr.decoded = 0; pr.prevP = 0; pr.updated = 0; }

          function tick() {
            if (disposed) return;
            if (!binding) { binding = getBinding(); if (binding) attach(); }
            if (!binding) { setView(null); return; }
            var snap = null;
            try { snap = binding.session.getSnapshot(); } catch (e) {}
            if (!snap || !snap.running) { resetStats(); setView(null); return; }

            var prov = '';
            try {
              var sel = binding.session.projections.faceOf('modelSelection').getSnapshot();
              prov = sel && sel.next && sel.next.provider ? String(sel.next.provider) : '';
            } catch (e) {}
            if (prov && prov.indexOf('local-') !== 0) { setView(null); return; }

            var entries = [];
            try { var win = binding.eventSource.getSnapshot(); entries = (win && win.entries) || []; } catch (e) {}
            var r = 0, a = 0, tstart = 0, first = 0, lastChunk = 0;
            for (var i = 0; i < entries.length; i++) {
              var item = entries[i];
              var ev = item && item.event;
              if (!ev) continue;
              if (ev.type === 'turn/start' && ev.time) { tstart = ev.time; continue; }
              if (ev.type !== 'assistant/live-chunk') continue;
              var chunk = ev.data && ev.data.chunk;
              if (!chunk) continue;
              if (ev.time && ev.time > lastChunk) lastChunk = ev.time;
              if (chunk.type === 'reasoning-delta' && typeof chunk.text === 'string') {
                r += chunk.text.length; if (chunk.text && !first) first = ev.time || 0;
              } else if (chunk.type === 'text-delta' && typeof chunk.text === 'string') {
                a += chunk.text.length; if (chunk.text && !first) first = ev.time || 0;
              }
            }
            var now = Date.now();
            // 轮询模型「吃提示词」的进度。长上下文下模型读 prompt 可能几十秒不出一个字，
            // 只有 llama-server /slots 的 n_prompt_tokens / n_prompt_tokens_processed 能反映它还在动。
            if (!pr.inFlight && now - pr.lastPoll >= 320) {
              pr.lastPoll = now;
              pr.inFlight = true;
              llamaApi('llama-progress').then(function (res) {
                pr.inFlight = false;
                if (disposed) return;
                var a = res && res.state === 'running' && res.active ? res.active : null;
                if (!a || !(a.prompt > 0)) { pr.active = false; pr.speed = 0; return; }
                var t = Date.now();
                if (pr.active && pr.prompt === a.prompt && t - pr.prevAt >= 120 && a.processed >= pr.prevP) {
                  var inst = (a.processed - pr.prevP) / ((t - pr.prevAt) / 1000);
                  pr.speed = pr.speed > 0 ? pr.speed * 0.55 + inst * 0.45 : inst;
                }
                pr.prevP = a.processed;
                pr.prevAt = t;
                pr.active = true;
                pr.updated = t;
                pr.prompt = a.prompt;
                pr.processed = a.processed;
                pr.cache = a.cache || 0;
                pr.decoded = a.decoded || 0;
              }).catch(function () { pr.inFlight = false; });
            }
            if (tstart && stats.tstart && tstart !== stats.tstart) resetStats();
            if (tstart) stats.tstart = tstart;
            if (!stats.tstart) stats.tstart = first || now;
            if (r > 0 && !stats.rFirst) stats.rFirst = first || stats.tstart || now;
            if (a > 0 && !stats.aFirst) stats.aFirst = first || now;
            if (r > stats.rMax) stats.rMax = r;
            if (a > stats.aMax) stats.aMax = a;

            var elapsed = now - stats.tstart;
            var phase = 'waiting';
            var head = '等待模型响应…';
            var detail = '';
            var pct = null;
            var stalled = !lastChunk || (now - lastChunk > 1500);
            var prLive = pr.active && (now - pr.updated) < 2500;
            if (prLive && pr.decoded === 0 && pr.processed < pr.prompt) {
              phase = 'prompt';
              pct = Math.max(0, Math.min(100, (pr.processed / pr.prompt) * 100));
              head = '模型正在读提示词…';
              detail = '已处理 ' + pr.processed + ' / ' + pr.prompt + ' token · ' + pct.toFixed(1) + '%';
              if (pr.speed > 0.05) detail += ' · ' + pr.speed.toFixed(1) + ' token/秒';
              if (pr.cache > 0) detail += ' · 命中缓存 ' + pr.cache;
            } else if (stalled) {
              if (stats.rMax > 0 || stats.aMax > 0) {
                head = '等待模型或工具…';
                detail = '累计 推理 ' + stats.rMax + ' 字' + (stats.aMax > 0 ? ' · 回答 ' + stats.aMax + ' 字' : '');
              } else if (prLive && pr.decoded > 0) {
                head = '提示词已读完，正在生成…';
                detail = '共处理 ' + pr.prompt + ' token' + (pr.cache > 0 ? '（缓存 ' + pr.cache + '）' : '');
              }
            } else if (stats.aMax > 0) {
              phase = 'answering';
              head = '生成回答中…';
              var asec = Math.max(0.2, (now - stats.aFirst) / 1000);
              detail = '回答 ' + stats.aMax + ' 字 · ' + (stats.aMax / asec).toFixed(1) + ' 字/秒';
              if (stats.rMax > 0) detail += ' · 推理 ' + stats.rMax + ' 字';
            } else if (stats.rMax > 0) {
              phase = 'reasoning';
              head = '推理中…';
              var rsec = Math.max(0.2, (now - stats.rFirst) / 1000);
              detail = '已推理 ' + stats.rMax + ' 字 · ' + (stats.rMax / rsec).toFixed(1) + ' 字/秒';
            }
            setView({ phase: phase, head: head, detail: detail, elapsed: elapsed, pct: pct });
          }

          binding = getBinding();
          if (binding) attach();
          tick();
          timer = setInterval(tick, 250);
          return function () {
            disposed = true;
            if (timer) clearInterval(timer);
            for (var i = 0; i < stops.length; i++) {
              try {
                if (typeof stops[i] === 'function') stops[i]();
                else if (stops[i] && typeof stops[i].dispose === 'function') stops[i].dispose();
              } catch (e) {}
            }
          };
        }, [sid]);

        if (!view) return null;
        return h('div', { className: 'dshlm-prog', role: 'status', 'aria-live': 'off', 'data-dshlm-progress': view.phase },
          h('div', { className: 'dshlm-prog-main' },
            h('div', { className: 'dshlm-prog-orb', 'aria-hidden': 'true' }, h('span', { className: 'dshlm-prog-orb-core' })),
            h('div', { className: 'dshlm-prog-text' },
              h('div', { className: 'dshlm-prog-topline' },
                h('span', { className: 'dshlm-prog-title' }, '推 理 进 度'),
                h('span', { className: 'dshlm-prog-head' }, view.head)
              ),
              h('div', null, view.detail
                ? h('span', { className: 'dshlm-prog-detail' }, view.detail)
                : h('span', { className: 'dshlm-prog-detail dshlm-prog-idle' }, '等待模型吐出第一个 token'))
            ),
            h('div', { className: 'dshlm-prog-time' },
              h('span', { className: 'dshlm-prog-time-label' }, '本轮已用'),
              h('span', { className: 'dshlm-prog-time-value' }, fmtElapsed(view.elapsed))
            )
          ),
          h('div', { className: 'dshlm-prog-track', 'aria-hidden': 'true' },
            view.pct != null ? h('div', { className: 'dshlm-prog-fill', style: { width: view.pct.toFixed(1) + '%' } }) : null,
            h('div', { className: 'dshlm-prog-sweep' }))
        );

      };
    }

    /* ------------------------------------------------------------------ */
    /* main panel                                                          */
    /* ------------------------------------------------------------------ */

    function apply(ctx) {
      ensureStyles();
      const InferenceProgressDock = createInferenceProgressDock(ctx);
      function LocalModelsPanel() {
        const [providers, setProviders] = useState(null);
        const [revision, setRevision] = useState(undefined);
        const [loadError, setLoadError] = useState('');
        const [notice, setNotice] = useState(null);
        const [busy, setBusy] = useState(false);
        const [confirmDel, setConfirmDel] = useState(null);
        const [formError, setFormError] = useState('');
        const [form, setForm] = useState({
          displayName: '',
          modelIds: '',
          baseURL: 'http://127.0.0.1:8080/v1',
          contextWindow: '32768',
          maxTokens: '4096',
          route: '',
          apiKey: '',
          thinkLevels: [],
        });
        const [scan, setScan] = useState({ status: 'scanning', servers: [] });
        const [llama, setLlama] = useState({ state: 'checking', pid: null, port: 8080, model: null, starting: null, busy: false, error: '' });
        const [promptAllow, setPromptAllow] = useState(null);
        const [promptOptions, setPromptOptions] = useState([]);
        const mounted = useRef(true);

        const refresh = useCallback(async function () {
          try {
            const r = await readNamespace(ctx.remote);
            if (!mounted.current) return r;
            setProviders(r.providers);
            setRevision(r.revision);
            setLoadError('');
            return r;
          } catch (e) {
            if (mounted.current) {
              setLoadError(errorText(e));
              setProviders(function (p) { return p === null ? {} : p; });
            }
            return null;
          }
        }, []);

        const runScan = useCallback(async function () {
          setScan(function (s) { return { status: 'scanning', servers: s && s.servers ? s.servers : [] }; });
          let servers = [];
          try { servers = await scanLocalServers(); } catch (e) { servers = []; }
          if (mounted.current) setScan({ status: 'done', servers: servers });
        }, []);

        const checkLlama = useCallback(async function () {
          try {
            const s = await llamaApi('llama-status');
            if (mounted.current) setLlama(function (l) { return Object.assign({}, l, { state: s.state, pid: s.pid, port: s.port, model: s.model || null, starting: s.state === 'running' ? null : l.starting, error: '' }); });
            return s;
          } catch (e) {
            if (mounted.current) setLlama(function (l) { return Object.assign({}, l, { state: 'error', error: '读取 llama-server 状态失败：' + errorText(e) }); });
            return null;
          }
        }, []);

        const loadWhitelist = useCallback(async function () {
          try {
            const r = await llamaApi('prompt-whitelist-get');
            if (!mounted.current) return;
            setPromptAllow(Array.isArray(r.allow) ? r.allow : []);
            setPromptOptions(Array.isArray(r.options) ? r.options : []);
          } catch (e) {
            if (mounted.current) { setPromptAllow([]); setPromptOptions([]); }
          }
        }, []);
        const togglePromptSource = useCallback(async function (kind) {
          const cur = Array.isArray(promptAllow) ? promptAllow : [];
          const next = cur.indexOf(kind) >= 0 ? cur.filter(function (x) { return x !== kind; }) : cur.concat([kind]);
          setPromptAllow(next);
          try { await llamaApi('prompt-whitelist-set', { allow: next }); }
          catch (e) { if (mounted.current) { setPromptAllow(cur); setNotice({ kind: 'err', text: '保存插件提示词白名单失败：' + errorText(e) }); } }
        }, [promptAllow]);

        useEffect(function () {
          mounted.current = true;
          refresh();
          runScan();
          checkLlama();
          loadWhitelist();
          const onFocus = function () { refresh(); };
          window.addEventListener('focus', onFocus);
          return function () {
            mounted.current = false;
            window.removeEventListener('focus', onFocus);
          };
        }, []);

        useEffect(function () {
          if (llama.state !== 'checking' && llama.state !== 'loading') return undefined;
          let alive = true;
          let ticks = 0;
          const tick = async function () {
            ticks += 1;
            try {
              const s = await llamaApi('llama-status');
              if (!alive) return;
              if (s.state === 'running') {
                setLlama(function (l) { return Object.assign({}, l, { state: 'running', pid: s.pid, port: s.port, model: s.model || l.model || null, starting: null, error: '' }); });
                setNotice(function (n) { return n && n.kind === 'ok' && /加载中/.test(n.text || '') ? { kind: 'ok', text: 'llama-server 已就绪（模型 ' + (s.model ? prettyModelName(s.model) : '未报告') + '，PID ' + (s.pid || '?') + '）。' } : n; });
                runScan();
                return;
              }
              if (llama.state === 'checking') {
                setLlama(function (l) { return Object.assign({}, l, { state: s.state, pid: s.pid, port: s.port, model: s.model || null }); });
                return;
              }
              if (ticks >= 90) {
                setLlama(function (l) { return Object.assign({}, l, { state: 'stopped', error: '等待 llama-server 启动超时（约 3 分钟）。请看 logs\\llama-server.err.log，或点「刷新状态」再试。' }); });
              }
            } catch (e) { /* keep waiting */ }
          };
          const t = setInterval(tick, 1800);
          return function () { alive = false; clearInterval(t); };
        }, [llama.state]);

        async function startSavedModel(model) {
          if (llama.busy) return;
          setNotice(null);
          setFormError('');
          if (llama.state === 'running' || llama.state === 'loading') {
            setNotice({ kind: 'err', text: 'llama-server 已在运行（' + (llama.model ? prettyModelName(llama.model) : 'PID ' + (llama.pid || '?')) + '）。要换模型请先点「停止 llama-server」，再点这个模型的「一键启动」。' });
            return;
          }
          if (!/\.(gguf|safetensors|bin)$/i.test(String((model && model.id) || ''))) {
            setNotice({ kind: 'err', text: '这个模型 ID 不是本机文件路径（需要是 .gguf 文件的完整路径），没法用 llama-server 一键启动。' });
            return;
          }
          setLlama(function (l) { return Object.assign({}, l, { busy: true, error: '' }); });
          try {
            const r = await llamaApi('llama-start', { modelPath: model.id, ctx: model.contextWindow });
            if (r.state === 'running') {
              setLlama(function (l) { return Object.assign({}, l, { busy: false, state: 'running', pid: r.pid, model: r.model || model.id, starting: null }); });
              setNotice({ kind: 'ok', text: 'llama-server 已经在运行（' + (r.model ? prettyModelName(r.model) + '，' : '') + 'PID ' + (r.pid || '?') + '）。' });
              runScan();
            } else if (r.started === false) {
              setLlama(function (l) { return Object.assign({}, l, { busy: false, state: r.state || l.state, pid: r.pid || l.pid, model: r.model || l.model }); });
              setNotice({ kind: 'ok', text: 'llama-server 正在启动中，请稍候…' });
            } else {
              setLlama(function (l) { return Object.assign({}, l, { busy: false, state: 'loading', error: '', starting: model.id }); });
              setNotice({ kind: 'ok', text: '已发出启动命令：' + prettyModelName(model.id) + '（ctx ' + (model.contextWindow || 8192) + '）加载中，约 15–60 秒；点上面的「停止 llama-server」可随时取消。' });
            }
          } catch (e) {
            setLlama(function (l) { return Object.assign({}, l, { busy: false, state: 'stopped', starting: null, error: '启动失败：' + errorText(e) }); });
          }
        }

        async function stopLlama() {
          if (llama.busy) return;
          setNotice(null);
          setLlama(function (l) { return Object.assign({}, l, { busy: true, error: '' }); });
          try {
            const r = await llamaApi('llama-stop');
            const st = r.state || 'stopped';
            setLlama(function (l) { return Object.assign({}, l, { busy: false, state: st, pid: r.pid === undefined ? l.pid : r.pid, model: st === 'running' ? (r.model !== undefined ? r.model : l.model) : null, starting: null, error: '' }); });
            if (st === 'stopped') {
              setNotice({ kind: 'ok', text: '已停止 llama-server（127.0.0.1:' + (r.port || 8080) + ' 不再监听）。' });
              runScan();
            } else {
              setNotice({ kind: 'err', text: '停止后服务仍在响应，请稍等片刻再点「刷新状态」；若仍不停，请看 logs\\llama-server.err.log。' });
            }
          } catch (e) {
            setLlama(function (l) { return Object.assign({}, l, { busy: false, error: '停止失败：' + errorText(e) }); });
          }
        }

        function set(field) {
          return function (ev) {
            const v = ev.target.value;
            setForm(function (f) { const n = Object.assign({}, f); n[field] = v; return n; });
          };
        }

        async function submit(ev) {
          if (ev && ev.preventDefault) ev.preventDefault();
          if (busy) return;
          setFormError('');
          setNotice(null);
          const name = form.displayName.trim();
          const ids = form.modelIds.split(/[,，\n]+/).map(function (s) { return s.trim(); }).filter(Boolean);
          const baseURL = form.baseURL.trim().replace(/\/+$/, '');
          const cw = Number(form.contextWindow);
          const mt = Number(form.maxTokens);
          if (!name) { setFormError('请填写显示名称（会显示在模型选择器里）。'); return; }
          if (!ids.length) { setFormError('请填写至少一个模型 ID（例如 qwen3-8b）。'); return; }
          if (!/^https?:\/\//i.test(baseURL)) { setFormError('接口地址需要以 http:// 或 https:// 开头，例如 http://127.0.0.1:8080/v1'); return; }
          try { new URL(baseURL); } catch (e) { setFormError('接口地址不是合法的 URL。'); return; }
          if (isAnthropicText(baseURL) || ids.some(function (id) { return isAnthropicText(id); })) { setFormError('本插件不支持 Anthropic / Claude：只接受 OpenAI 兼容的本机模型与接口。'); return; }
          if (!Number.isFinite(cw) || cw <= 0 || Math.floor(cw) !== cw) { setFormError('上下文窗口需要是正整数。'); return; }
          if (!Number.isFinite(mt) || mt <= 0 || Math.floor(mt) !== mt) { setFormError('最大输出需要是正整数。'); return; }

          const existing = providers || {};
          const wanted = form.route.trim().toLowerCase();
          let route;
          if (wanted) {
            if (!/^[a-z0-9][a-z0-9_-]*$/.test(wanted)) { setFormError('路由标识只能包含小写字母、数字、- 和 _，且以字母或数字开头。'); return; }
            if (existing[wanted]) { setFormError('路由标识「' + wanted + '」已存在，请换一个。'); return; }
            route = wanted;
          } else {
            route = uniqueRoute('local-' + (slugify(ids[0]) || 'model'), existing);
          }
          const keyRef = apiKeyRef(route);
          const keyVal = form.apiKey.trim() || 'local-key';
          const uniqueIds = ids.filter(function (id, i) { return ids.indexOf(id) === i; });
          const thinkLevels = form.thinkLevels.slice();
          const profile = {
            displayName: name,
            apiKeyEnv: keyRef,
            api: 'openai-completions',
            baseURL: baseURL,
            models: uniqueIds.map(function (id) {
              const entry = { id: id, input: ['text'], contextWindow: cw, maxTokens: mt };
              applyThinkToEntry(entry, thinkLevels);
              return entry;
            }),
          };
          const defaultThink = defaultThinkLevel(thinkLevels);
          if (defaultThink) profile.reasoning = defaultThink;

          setBusy(true);
          try {
            const remote = ctx.remote;
            const cred = await remote.credentials.set(keyRef, keyVal);
            if (cred && cred.ok === false) throw new Error((cred.error && cred.error.message) || '写入 API Key 失败');
            const fresh = await readNamespace(remote);
            const res = await remote.settings.mutate(NS, [{ op: 'set', path: ['providers', route], value: profile }], fresh.revision);
            if (res && res.ok === false) {
              if (res.error && res.error.code === 'settings/conflict') {
                await refresh();
                throw new Error('模型设置刚被其他页面改过，列表已刷新，请再点一次「添加」。');
              }
              throw new Error((res.error && res.error.message) || '写入模型设置失败');
            }
            await refresh();
            setNotice({ kind: 'ok', text: '已添加「' + name + '」（路由 ' + route + '，模型 ' + uniqueIds.join('、') + '）。现在可以在输入框的模型菜单里选择它。' });
            setForm(function (f) { return Object.assign({}, f, { displayName: '', modelIds: '', route: '', apiKey: '', thinkLevels: [] }); });
          } catch (e) {
            setFormError(errorText(e));
          } finally {
            setBusy(false);
          }
        }

        async function remove(route) {
          if (busy) return;
          setBusy(true);
          setNotice(null);
          setFormError('');
          try {
            const remote = ctx.remote;
            const fresh = await readNamespace(remote);
            const res = await remote.settings.mutate(NS, [{ op: 'unset', path: ['providers', route] }], fresh.revision);
            if (res && res.ok === false) {
              if (res.error && res.error.code === 'settings/conflict') {
                await refresh();
                throw new Error('模型设置刚被其他页面改过，列表已刷新，请再点一次删除。');
              }
              throw new Error((res.error && res.error.message) || '删除失败');
            }
            setConfirmDel(null);
            await refresh();
            setNotice({ kind: 'ok', text: '已删除路由 ' + route + '，它不再出现在模型选择器里。' });
          } catch (e) {
            setFormError(errorText(e));
          } finally {
            setBusy(false);
          }
        }

        async function toggleThink(route, model, level) {
          if (busy) return;
          setBusy(true);
          setNotice(null);
          setFormError('');
          try {
            const remote = ctx.remote;
            const fresh = await readNamespace(remote);
            const cur = fresh.providers[route];
            if (!cur) throw new Error('这个模型已经不在设置里了，请点「刷新」后重试。');
            const next = JSON.parse(JSON.stringify(cur));
            const list = Array.isArray(next.models) ? next.models : [];
            const mi = list.findIndex(function (m) { return m && String(m.id) === String(model.id); });
            if (mi < 0) throw new Error('在路由 ' + route + ' 里找不到模型 ' + model.id + '，请点「刷新」后重试。');
            const entry = list[mi];
            let levels = modelThinkLevels(entry);
            if (levels.indexOf(level) >= 0) levels = levels.filter(function (x) { return x !== level; });
            else levels = levels.concat([level]);
            const nonOff = levels.filter(function (x) { return x !== 'off'; });
            if (!nonOff.length) levels = [];
            applyThinkToEntry(entry, levels);
            const anyThink = list.some(modelHasThinking);
            if (levels.length) {
              next.reasoning = defaultThinkLevel(levels);
            } else if (!anyThink) {
              delete next.reasoning;
            }
            const res = await remote.settings.mutate(NS, [{ op: 'set', path: ['providers', route], value: next }], fresh.revision);
            if (res && res.ok === false) {
              if (res.error && res.error.code === 'settings/conflict') {
                await refresh();
                throw new Error('模型设置刚被其他页面改过，列表已刷新，请再点一次。');
              }
              throw new Error((res.error && res.error.message) || '写入思考等级失败');
            }
            await refresh();
            setNotice({ kind: 'ok', text: levels.length
              ? ('已把「' + (entry.name || prettyModelName(entry.id)) + '」的思考等级设为：' + thinkLabel(levels) + '（默认 ' + next.reasoning + '）。在输入框的模型菜单里切换具体等级。')
              : ('已关闭「' + (entry.name || prettyModelName(entry.id)) + '」的思考等级：模型菜单里不再为它显示 Effort 行。') });
          } catch (e) {
            setFormError(errorText(e));
          } finally {
            setBusy(false);
          }
        }

        function savedRoutesFor(server, map) {
          const target = normBase(server.baseURL);
          const keys = Object.keys(map || {});
          const out = [];
          for (let i = 0; i < keys.length; i++) {
            const p = map[keys[i]];
            if (p && !isAnthropicProvider(p) && normBase(p.baseURL) === target) out.push(keys[i]);
          }
          return out;
        }

        function savedModelRoutes(server, map) {
          const routes = savedRoutesFor(server, map);
          const known = {};
          routes.forEach(function (r) {
            const p = map[r];
            ((p && Array.isArray(p.models) && p.models) || []).forEach(function (m) { if (m && m.id) known[String(m.id)] = r; });
          });
          return known;
        }

        function missingModels(server, map) {
          const known = savedModelRoutes(server, map);
          return (server.models || []).filter(function (m) { return m && m.id && !known[String(m.id)]; });
        }

        function newModelEntry(m) {
          const raw = Math.round(Number(m.contextWindow)) > 0 ? Math.round(Number(m.contextWindow)) : 8192;
          // DSH 的 pi-ai 适配器会给输入预留 4096 个安全 token；contextWindow 太小时 max_tokens 会被压成 1。
          const cw = raw >= 8192 ? raw : 8192;
          return { id: m.id, input: ['text'], contextWindow: cw, maxTokens: Math.min(4096, cw) };
        }

        async function addDiscovered(server) {
          const remote = ctx.remote;
          const added = [];
          for (let guard = 0; guard < 32; guard++) {
            const fresh = await readNamespace(remote);
            const missing = missingModels(server, fresh.providers);
            if (!missing.length) break;
            // One saved provider route per model: models served by the same endpoint stay separate
            // entries in the model picker and in the list below (they never share one card).
            const m = missing[0];
            const base = 'local-' + (slugify(prettyModelName(m.id)) || ('port-' + server.port));
            const route = uniqueRoute(base, fresh.providers);
            const keyRef = apiKeyRef(route);
            const models = [newModelEntry(m)];
            const displayName = '本地 ' + (prettyModelName(m.id) || server.kind);
            const profile = { displayName: displayName, apiKeyEnv: keyRef, api: 'openai-completions', baseURL: server.baseURL, models: models };
            const cred = await remote.credentials.set(keyRef, 'local-key');
            if (cred && cred.ok === false) throw new Error((cred.error && cred.error.message) || '写入 API Key 失败');
            const res = await remote.settings.mutate(NS, [{ op: 'set', path: ['providers', route], value: profile }], fresh.revision);
            if (res && res.ok === false) {
              if (res.error && res.error.code === 'settings/conflict') throw new Error('模型设置刚被其他页面改过，请再点一次「一键接入」。');
              throw new Error((res.error && res.error.message) || '写入模型设置失败');
            }
            added.push({ route: route, displayName: displayName, model: prettyModelName(m.id) });
          }
          return added;
        }

        async function addOne(server) {
          if (busy) return;
          setBusy(true);
          setNotice(null);
          setFormError('');
          try {
            const added = await addDiscovered(server);
            await refresh();
            if (added.length) {
              setNotice({ kind: 'ok', text: '已接入 ' + added.length + ' 个本机模型（每个模型单独一个路由）：' + added.map(function (a) { return '「' + a.displayName + '」→ 路由 ' + a.route; }).join('；') + '。现在可以在输入框的模型菜单里选择它们。' });
            } else {
              setNotice({ kind: 'ok', text: '检测到的模型都已经接入了，无需重复添加。' });
            }
          } catch (e) {
            setNotice({ kind: 'err', text: '接入失败：' + errorText(e) });
          } finally {
            setBusy(false);
          }
        }

        async function addAll() {
          if (busy) return;
          setBusy(true);
          setNotice(null);
          setFormError('');
          const added = [];
          const failed = [];
          try {
            for (let i = 0; i < scan.servers.length; i++) {
              const s = scan.servers[i];
              const fresh0 = await readNamespace(ctx.remote);
              if (missingModels(s, fresh0.providers).length === 0) continue;
              try {
                const r = await addDiscovered(s);
                r.forEach(function (x) { added.push(x); });
              } catch (e) {
                failed.push(prettyModelName(s.models[0].id) + '：' + errorText(e));
              }
            }
            await refresh();
            if (added.length) {
              setNotice({
                kind: failed.length ? 'err' : 'ok',
                text: '已一键接入 ' + added.length + ' 个本机模型：' + added.map(function (a) { return '「' + a.displayName + '」→ 路由 ' + a.route; }).join('；') + '。现在可以在输入框的模型菜单里选择它们。' + (failed.length ? '\n部分失败：' + failed.join('；') : ''),
              });
            } else if (failed.length) {
              setNotice({ kind: 'err', text: '接入失败：' + failed.join('；') });
            } else {
              setNotice({ kind: 'ok', text: '检测到的模型都已经接入了，无需重复添加。' });
            }
          } finally {
            setBusy(false);
          }
        }

        const all = providers || {};
        const localEntries = Object.keys(all)
          .filter(function (route) { return all[route] && isLocalURL(all[route].baseURL) && !isAnthropicProvider(all[route]); })
          .sort();
        const missingByOrigin = {};
        scan.servers.forEach(function (s) { missingByOrigin[s.origin] = missingModels(s, all); });
        const pendingCount = scan.servers.filter(function (s) { return missingByOrigin[s.origin].length > 0; }).length;

        /* ---------- styles ---------- */
        const pageStyle = {
          height: '100%', overflowY: 'auto', boxSizing: 'border-box',
          background: 'var(--dsw-alias-bg-base)', color: 'var(--dsw-alias-label-primary)', fontFamily: INHERIT,
        };
        const innerStyle = { maxWidth: 880, margin: '0 auto', padding: '34px 28px 72px' };
        const titleRowStyle = { display: 'flex', alignItems: 'center', gap: 12, margin: '0 0 8px' };
        const h1Style = { fontSize: 22, fontWeight: 650, margin: 0, letterSpacing: '.2px' };
        const subStyle = { fontSize: 13, lineHeight: 1.65, color: 'var(--dsw-alias-label-secondary)', margin: '0 0 26px' };
        const sectionTitle = { fontSize: 14, fontWeight: 600, margin: '0 0 12px', display: 'flex', alignItems: 'center', gap: 8 };
        const countBadge = { fontSize: 11, fontWeight: 500, padding: '1px 8px', borderRadius: 999, background: 'var(--dsw-alias-bg-layer-2)', color: 'var(--dsw-alias-label-secondary)', border: '1px solid var(--dsw-alias-border-l1)' };
        const cardStyle = { background: 'var(--dsw-alias-bg-layer-1)', border: '1px solid var(--dsw-alias-border-l1)', borderRadius: 12, padding: '16px 18px', marginBottom: 12 };
        const muted = { fontSize: 12, color: 'var(--dsw-alias-label-secondary)' };
        const divider = { height: 1, background: 'var(--dsw-alias-border-l1)', margin: '26px 0 22px', border: 0 };
        const gridStyle = { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px 16px' };
        const actionsRow = { display: 'flex', alignItems: 'center', gap: 12, marginTop: 18, flexWrap: 'wrap' };

        /* ---------- render: providers list ---------- */
        const listChildren = [];
        if (providers === null) {
          listChildren.push(h('div', { key: 'loading', style: Object.assign({}, cardStyle, muted) }, '正在读取模型设置…'));
        } else if (localEntries.length === 0) {
          listChildren.push(
            h('div', { key: 'empty', style: Object.assign({}, cardStyle, { borderStyle: 'dashed', color: 'var(--dsw-alias-label-secondary)', fontSize: 13, lineHeight: 1.6 }) },
              '还没有接入本机模型。点上面的「一键接入」，或用下面的表单手动添加（llama.cpp / Ollama / vLLM 等本机服务的接口地址、模型 ID）。')
          );
        } else {
          localEntries.forEach(function (route) {
            const p = all[route] || {};
            const models = Array.isArray(p.models) ? p.models : [];
            const deleting = confirmDel === route;
            const chips = [];
            models.forEach(function (m, i) {
              const label = (m && (m.name || prettyModelName(m.id) || m.id)) || ('#' + (i + 1));
              const bits = [];
              if (m && m.contextWindow) bits.push('ctx ' + m.contextWindow);
              if (m && m.maxTokens) bits.push('out ' + m.maxTokens);
              chips.push(
                h('span', { key: 'm' + i, className: 'dshlm-chip', title: m && m.id ? m.id : '' },
                  h('span', { style: { fontFamily: MONO } }, label),
                  bits.length ? h('span', { style: { fontSize: 11, color: 'var(--dsw-alias-label-secondary)' } }, '· ' + bits.join(' / ')) : null)
              );
            });
            listChildren.push(
              h('div', { key: route, style: cardStyle },
                h('div', { style: { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' } },
                  h('div', { style: { fontSize: 15, fontWeight: 600, lineHeight: 1.4 } }, p.displayName || route),
                  h('span', { className: 'dshlm-chip dshlm-chip-muted', style: { fontFamily: MONO } }, route),
                  h('div', { style: { flex: 1 } }),
                  deleting
                    ? h(React.Fragment, null,
                        h('button', { type: 'button', className: 'dshlm-btn dshlm-btn-danger', disabled: busy, onClick: function () { remove(route); } }, '确认删除'),
                        h('button', { type: 'button', className: 'dshlm-btn', disabled: busy, style: { marginLeft: 8 }, onClick: function () { setConfirmDel(null); } }, '取消'))
                    : h('button', { type: 'button', className: 'dshlm-btn dshlm-btn-ghost dshlm-btn-danger', onClick: function () { setConfirmDel(route); } }, '删除')
                ),
                h('div', { style: { marginTop: 8, fontSize: 12, lineHeight: 1.6, color: 'var(--dsw-alias-label-secondary)', wordBreak: 'break-all' } },
                  h('span', { style: { fontFamily: MONO } }, p.baseURL || '（未填接口地址）'),
                  h('span', null, '  ·  ' + (p.api || 'openai-completions')),
                  p.apiKeyEnv ? h('span', null, '  ·  key 引用 ' + p.apiKeyEnv) : null),
                h('div', { style: { marginTop: 10, display: 'flex', flexWrap: 'wrap', gap: 6 } }, chips.length ? chips : h('span', { style: muted }, '没有模型')),
                (function () {
                  if (!models.length) return null;
                  const rows = models.map(function (m, i) {
                    const levels = modelThinkLevels(m);
                    const toggles = THINK_LEVELS.map(function (lv) {
                      const on = levels.indexOf(lv.id) >= 0;
                      return h('button', { key: lv.id, type: 'button', className: 'dshlm-btn' + (on ? ' dshlm-btn-on' : ''), style: { padding: '2px 10px', fontSize: 12 }, disabled: busy, title: '切换「' + (m.name || prettyModelName(m.id)) + '」的思考等级「' + lv.label + '」', onClick: function () { toggleThink(route, m, lv.id); } }, lv.label);
                    });
                    return h('div', { key: 'th' + i, style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 8 } },
                      h('span', { style: muted }, (models.length > 1 ? (prettyModelName(m.id) + ' · ') : '') + '思考等级：'),
                      toggles,
                      modelHasThinking(m)
                        ? h('span', { style: { fontSize: 11, color: 'var(--dsw-alias-label-secondary)' } }, '（在输入框的模型菜单里切换具体等级）')
                        : h('span', { style: { fontSize: 11, color: 'var(--dsw-alias-label-secondary)' } }, '未启用：模型菜单里不显示思考等级'));
                  });
                  return h('div', null, rows);
                })(),
                (function () {
                  const startables = models.filter(function (m) { return isStartableModel(p, m); });
                  if (!startables.length) return null;
                  const running = llama.state === 'running' && llama.model ? String(llama.model) : '';
                  const rows = [];
                  startables.forEach(function (m, i) {
                    const isRunning = running && running === String(m.id);
                    const isStarting = llama.state === 'loading' && llama.starting === String(m.id);
                    if (isRunning) {
                      rows.push(h('span', { key: 'run' + i, className: 'dshlm-chip', title: m.id }, h('span', { className: 'dshlm-dot dshlm-dot-on' }), h('span', null, 'llama-server 运行中')));
                    } else {
                      rows.push(h('button', { key: 'st' + i, type: 'button', className: 'dshlm-btn dshlm-btn-primary', style: { padding: '5px 14px' }, disabled: llama.busy || llama.state === 'checking', title: '用这个模型启动 llama-server：' + m.id, onClick: function () { startSavedModel(m); } }, isStarting ? '启动中…' : '一键启动'));
                    }
                  });
                  return h('div', { style: { marginTop: 10, display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 } },
                    h('span', { style: muted }, '一键启动 llama-server：'),
                    rows);
                })(),
                deleting
                  ? h('div', { style: { marginTop: 10, fontSize: 12, lineHeight: 1.55, color: 'var(--dsw-alias-state-error-primary)' } }, '删除路由 ' + route + ' 后，模型选择器里不再出现它；已保存的 API Key 凭据不会被清除。')
                  : null
              )
            );
          });
        }

        /* ---------- render: discovered running servers ---------- */
        const scanChildren = [];
        if (!scan.servers.length) {
          scanChildren.push(
            h('div', { key: scan.status === 'scanning' ? 'scanning' : 'none', style: Object.assign({}, cardStyle, { borderStyle: 'dashed', color: 'var(--dsw-alias-label-secondary)', fontSize: 13, lineHeight: 1.6 }) },
              scan.status === 'scanning'
                ? '正在扫描本机常见端口上的模型服务（llama.cpp 8080–8099、Ollama 11434、LM Studio 1234、vLLM 8000 等）…'
                : '没有发现正在运行的本机模型服务。请先启动本地模型服务（llama-server / Ollama / vLLM / LM Studio 等）再点「重新扫描」。如果服务改了端口或不允许浏览器跨域访问，可以在下面手动填写接口地址。')
          );
        } else {
          scan.servers.forEach(function (s) {
            const missing = missingByOrigin[s.origin] || [];
              const savedRoutes = savedRoutesFor(s, all);
              const addedRoute = savedRoutes.length ? savedRoutes[0] : null;
              const savedMap = savedModelRoutes(s, all);
              const chips = s.models.map(function (m, i) {
                return h('span', { key: 'sm' + i, className: 'dshlm-chip', title: m.id },
                  h('span', { style: { fontFamily: MONO } }, m.label || m.id),
                  h('span', { style: { fontSize: 11, color: 'var(--dsw-alias-label-secondary)' } }, '· ' + (m.contextWindow ? ('ctx ' + m.contextWindow) : 'ctx 未知，默认 8192')),
                  savedMap[String(m.id)] ? h('span', { style: { fontSize: 11, color: 'var(--dsw-alias-brand-primary)' } }, '· 已接入') : null);
              });
            scanChildren.push(
              h('div', { key: s.origin, style: cardStyle },
                h('div', { style: { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' } },
                  h('div', { style: { fontSize: 15, fontWeight: 600, lineHeight: 1.4 } }, s.kind),
                  h('span', { className: 'dshlm-chip dshlm-chip-muted', style: { fontFamily: MONO } }, s.origin),
                  h('div', { style: { flex: 1 } }),
                  missing.length === 0
                    ? h('span', { className: 'dshlm-chip' }, '已接入 → ' + savedRoutes.join('、'))
                    : h('button', { type: 'button', className: 'dshlm-btn dshlm-btn-primary', disabled: busy, onClick: function () { addOne(s); } }, '一键接入' + (missing.length > 1 ? ('（' + missing.length + ' 个模型）') : ''))
                ),
                h('div', { style: { marginTop: 10, display: 'flex', flexWrap: 'wrap', gap: 6 } }, chips)
              )
            );
          });
        }

        /* ---------- render: llama-server service control ---------- */
        const llamaLabel = llama.state === 'running' ? '运行中'
          : llama.state === 'loading' ? '启动中…'
          : llama.state === 'stopped' ? '未运行'
          : llama.state === 'checking' ? '检查中…' : '状态未知';
        const llamaDotClass = 'dshlm-dot' + (llama.state === 'running' ? ' dshlm-dot-on' : (llama.state === 'loading' || llama.state === 'checking') ? ' dshlm-dot-busy' : '');
        let startableCount = 0;
        localEntries.forEach(function (route) {
          const p = all[route] || {};
          (Array.isArray(p.models) ? p.models : []).forEach(function (m) { if (isStartableModel(p, m)) startableCount += 1; });
        });
        const llamaService = h('div', null,
          h('div', { style: sectionTitle },
            h('span', null, '本机模型服务'),
            h('span', { style: countBadge }, 'llama-server · :' + (llama.port || 8080))),
          h('div', { style: cardStyle },
            h('div', { style: { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' } },
              h('span', { style: { fontSize: 15, fontWeight: 600 } }, 'llama-server（本机模型服务）'),
              h('span', { className: 'dshlm-chip' }, h('span', { className: llamaDotClass }), h('span', null, llamaLabel)),
              llama.state === 'running' && llama.pid ? h('span', { className: 'dshlm-chip dshlm-chip-muted', style: { fontFamily: MONO } }, 'PID ' + llama.pid) : null,
              h('div', { style: { flex: 1 } }),
              (llama.state === 'running' || llama.state === 'loading')
                ? h('button', { type: 'button', className: 'dshlm-btn dshlm-btn-danger', disabled: llama.busy, onClick: stopLlama }, llama.busy ? '正在停止…' : '停止 llama-server')
                : null),
            h('div', { style: { marginTop: 8, fontSize: 12, lineHeight: 1.6, color: 'var(--dsw-alias-label-secondary)', wordBreak: 'break-all', whiteSpace: 'pre-wrap' } },
              llama.state === 'running'
                ? ('当前模型：' + (llama.model ? (prettyModelName(llama.model) + '（' + llama.model + '）') : '（服务未报告模型名）') + ' · 端点 http://127.0.0.1:' + (llama.port || 8080) + '/v1。停止只关掉这个 llama-server，不影响 Ollama 等其他服务。')
                : ('在下面「已接入的本机模型」里，对模型 ID 是本机 GGUF 文件完整路径的模型点「一键启动」，就会用该模型启动 llama-server（127.0.0.1:' + (llama.port || 8080) + '）。加载约 12–30 秒；停止只关掉这个 llama-server。' + (llama.state === 'stopped' && startableCount === 0 ? '\n目前没有可一键启动的已保存模型：请先在下面添加模型（模型 ID 填 .gguf 文件的完整路径）。' : ''))),
            llama.error ? h('div', { style: { marginTop: 8, fontSize: 12.5, lineHeight: 1.55, color: 'var(--dsw-alias-state-error-primary)', whiteSpace: 'pre-wrap' } }, llama.error) : null));

        /* ---------- render: plugin prompt whitelist (standard-mode local models) ---------- */
        const allowList = Array.isArray(promptAllow) ? promptAllow : [];
        const whitelistSection = h('div', null,
          h('div', { style: sectionTitle },
            h('span', null, '插件提示词白名单（本地模型）'),
            h('span', { style: countBadge }, promptAllow === null ? '…' : (allowList.length ? '放行 ' + allowList.length + ' 类' : '默认全禁')),
            h('div', { style: { flex: 1 } }),
            h('button', { type: 'button', className: 'dshlm-btn', onClick: loadWhitelist }, '重新读取')),
          h('div', { style: cardStyle },
            h('div', { style: { fontSize: 12, lineHeight: 1.65, color: 'var(--dsw-alias-label-secondary)' } },
              '本地模型（local-* provider）在标准模式下，其它插件往对话里注入的 <system-reminder> 提示（技能目录、AGENTS.md 指令、时间、工作目录、CUA 动态等）默认全部丢弃，只保留下面勾选的来源。点一下即保存，下一次请求起生效；工具定义与系统提示词不受这里影响。'),
            h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 } },
              promptOptions.map(function (o) {
                const on = allowList.indexOf(o.kind) >= 0;
                return h('button', { key: o.kind, type: 'button', className: 'dshlm-btn' + (on ? ' dshlm-btn-on' : ''), style: { padding: '5px 12px', fontSize: 12 }, title: 'source.kind = ' + o.kind, onClick: function () { togglePromptSource(o.kind); } }, o.label);
              })),
            promptAllow !== null && promptOptions.length === 0 ? h('div', { style: { marginTop: 8, fontSize: 12, color: 'var(--dsw-alias-state-error-primary)' } }, '读取白名单失败：检查插件宿主是否已重载。') : null),
        );

        /* ---------- render: whole panel ---------- */
        return h(
          'div',
          { style: pageStyle },
          h('style', null, CSS),
          h('div', { style: innerStyle },
            h('div', { style: titleRowStyle },
              h('span', { style: { display: 'inline-flex', color: 'var(--dsw-alias-brand-primary)' } }, h(LocalModelsIcon, { size: 26 })),
              h('h1', { style: h1Style }, '本机模型'),
              h('div', { style: { flex: 1 } }),
              h('button', { type: 'button', className: 'dshlm-btn', disabled: busy || scan.status === 'scanning', onClick: function () { refresh(); runScan(); checkLlama(); loadWhitelist(); } }, '刷新')
            ),
            h('p', { style: subStyle },
              '把本机运行的、OpenAI 兼容的模型服务（llama.cpp / llama-server、Ollama、vLLM 等）接进 DeepSeek Harness 的模型列表。',
              '这里写的是「设置 → 模型」页同一份配置（llm-pi-ai 的 providers），添加后会立即出现在输入框的模型菜单里。'),

            notice ? h(Notice, { notice: notice }) : null,
            loadError ? h(Notice, { notice: { kind: 'err', text: '读取模型设置失败：' + loadError } }) : null,

            llamaService,

            whitelistSection,

            h('div', { style: sectionTitle },
              h('span', null, '检测到正在运行的本机模型'),
              h('span', { style: countBadge }, scan.status === 'scanning' && !scan.servers.length ? '…' : String(scan.servers.length)),
              h('div', { style: { flex: 1 } }),
              h('button', { type: 'button', className: 'dshlm-btn', disabled: busy || scan.status === 'scanning', onClick: function () { runScan(); } }, scan.status === 'scanning' ? '扫描中…' : '重新扫描'),
              pendingCount > 0
                ? h('button', { type: 'button', className: 'dshlm-btn dshlm-btn-primary', style: { padding: '7px 16px' }, disabled: busy || scan.status === 'scanning', onClick: addAll }, busy ? '接入中…' : '一键接入（' + pendingCount + '）')
                : null),
            h('div', null, scanChildren),

            h('hr', { style: divider }),

            h('div', { style: sectionTitle },
              h('span', null, '已接入的本机模型'),
              h('span', { style: countBadge }, providers === null ? '…' : String(localEntries.length))),
            h('div', null, listChildren),

            h('hr', { style: divider }),

            h('div', { style: sectionTitle }, h('span', null, '添加本机模型')),
            h('div', { style: Object.assign({}, cardStyle, { marginBottom: 0 }) },
              h('form', { onSubmit: submit, autoComplete: 'off' },
                h('div', { style: gridStyle },
                  h(Field, { label: '显示名称', hint: '模型菜单里看到的名字，例如「本地 Qwen3-8B」。' },
                    h('input', { className: 'dshlm-input', value: form.displayName, onChange: set('displayName'), placeholder: '本地 Qwen3-8B', spellCheck: false })),
                  h(Field, { label: '模型 ID', hint: '服务里模型的名字，多个用逗号分隔，例如 qwen3-8b, qwen2.5-7b-instruct。' },
                    h('input', { className: 'dshlm-input', value: form.modelIds, onChange: set('modelIds'), placeholder: 'qwen3-8b', spellCheck: false })),
                  h(Field, { label: '接口地址', hint: 'OpenAI 兼容的 base URL（通常以 /v1 结尾）。' },
                    h('input', { className: 'dshlm-input', value: form.baseURL, onChange: set('baseURL'), placeholder: 'http://127.0.0.1:8080/v1', spellCheck: false, style: { fontFamily: MONO, fontSize: 12.5 } })),
                  h(Field, { label: '路由标识', optional: true, hint: '模型的 provider 前缀，留空自动生成，例如 local-qwen3-8b。' },
                    h('input', { className: 'dshlm-input', value: form.route, onChange: set('route'), placeholder: '留空自动生成', spellCheck: false, style: { fontFamily: MONO, fontSize: 12.5 } })),
                  h(Field, { label: '上下文窗口', hint: 'contextWindow，按服务实际加载的长度填；至少 8192（DSH 会预留 4096 安全 token，太小会把输出截成 1 个 token）。' },
                    h('input', { className: 'dshlm-input', value: form.contextWindow, onChange: set('contextWindow'), inputMode: 'numeric', placeholder: '32768', spellCheck: false })),
                  h(Field, { label: '最大输出', hint: 'maxTokens，单次最多生成的 token 数。' },
                    h('input', { className: 'dshlm-input', value: form.maxTokens, onChange: set('maxTokens'), inputMode: 'numeric', placeholder: '4096', spellCheck: false })),
                  h(Field, { label: 'API Key', optional: true, hint: '本机服务一般不需要鉴权，留空会存一个占位 key（local-key）。', style: { gridColumn: '1 / -1' } },
                    h('input', { className: 'dshlm-input', type: 'password', value: form.apiKey, onChange: set('apiKey'), placeholder: '留空 = 本地服务无需鉴权', spellCheck: false, autoComplete: 'new-password' })),
                  h(Field, { label: '思考等级', optional: true, hint: '勾选该模型支持的思考等级（添加后在输入框的模型菜单里切换）。本地 llama.cpp + Qwen 模板走 chat_template_kwargs.enable_thinking：「关」= 不思考，其他等级 = 开思考。不选 = 非思考模型，模型菜单里不显示思考等级。', style: { gridColumn: '1 / -1' } },
                    h('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap' } },
                      THINK_LEVELS.map(function (lv) {
                        const on = form.thinkLevels.indexOf(lv.id) >= 0;
                        return h('button', {
                          key: lv.id, type: 'button', className: 'dshlm-btn' + (on ? ' dshlm-btn-on' : ''), disabled: busy, style: { padding: '5px 14px' },
                          onClick: function () {
                            setForm(function (f) {
                              const has = f.thinkLevels.indexOf(lv.id) >= 0;
                              const next = has ? f.thinkLevels.filter(function (x) { return x !== lv.id; }) : f.thinkLevels.concat([lv.id]);
                              return Object.assign({}, f, { thinkLevels: next });
                            });
                          },
                        }, lv.label);
                      })))
                ),
                formError
                  ? h('div', { role: 'alert', style: { marginTop: 14, fontSize: 13, lineHeight: 1.55, color: 'var(--dsw-alias-state-error-primary)', whiteSpace: 'pre-wrap', wordBreak: 'break-word' } }, formError)
                  : null,
                h('div', { style: actionsRow },
                  h('button', { type: 'submit', className: 'dshlm-btn dshlm-btn-primary', disabled: busy || providers === null }, busy ? '写入中…' : '添加模型'),
                  h('span', { style: muted }, '添加后立即生效，可在输入框的模型菜单里选择；这里只读取接口地址指向本机 / 局域网的 provider。')
                )
              )
            ),
            h('div', { style: { marginTop: 18, fontSize: 12, lineHeight: 1.7, color: 'var(--dsw-alias-label-secondary)' } },
              '提示：这里只读写接口地址指向本机 / 局域网的 provider（写入 DSH 的 llm-pi-ai 设置和凭据引用）；删除某个 provider 不会停掉 llama-server，也不会删除其他 provider 或你的对话。上面的「停止 llama-server」/ 模型旁的「一键启动」只调用插件目录里的 start-llama.ps1 / stop-llama.ps1（只认 llama-server 进程）。')
          )
        );
      }

      const icon = function SidebarEntry(props) {
        return h(LocalModelsIcon, { size: (props && props.size) || 16 });
      };

      ctx.slots.inject('main', function () {
        return ctx.slots.register({ name: 'main', key: 'local-models' }, LocalModelsPanel);
      });
      ctx.slots.inject('sidebar.panellist', function () {
        return ctx.slots.register({ name: 'sidebar.panellist', id: 'local-models', order: 25, label: function () { return '本机模型'; } }, icon);
      });
      ctx.slots.inject('conversation.input.dock', function () {
        return ctx.slots.register({ name: 'conversation.input.dock', id: 'inference-progress', order: 30, label: '推理进度' }, InferenceProgressDock);
      });
    }

    return {
      inject: ['slots', 'remote', 'remote.settings', 'remote.credentials', 'sessions'],
      apply: apply,
    };
  },
});

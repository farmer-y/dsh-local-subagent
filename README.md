# dsh-local-subagent — 本机模型（Local models）

把**运行在本机的 OpenAI 兼容模型服务**（llama.cpp、Ollama、vLLM、LM Studio）接进 DeepSeek Harness：侧边栏一个「本机模型」面板，加上两套可选的轻量预设。插件不预置任何模型、API Key、人设或供应商偏好——所有模型由你自己添加。

> 当前版本：v0.7.0（中性通用版，适配 DSH 0.4.0-rc.1）· 仅支持 OpenAI 兼容本机服务，不支持 Anthropic / Claude。

## 功能

- **侧边栏「本机模型」面板**：扫描、接入、管理本机模型服务。
- **自动扫描本机端口**：打开面板时扫描常见本地端口（Ollama 11434、LM Studio 1234、vLLM 8000–8010 / 1337 / 5000 / 5001、llama.cpp 8080–8099、9997、18080），读取 `/v1/models` 等接口，识别正在运行的服务、模型名与上下文长度。
- **一键接入 / 手动添加**：把服务写进 DSH 的 `llm-pi-ai` provider 配置，出现在输入框的模型菜单里。**一个模型一条路由**，同一台 llama-server 上的多个模型不会挤在同一个 provider 里。也支持手填接口地址、模型 ID、上下文窗口、最大输出与 API Key。
- **启停 llama-server**：若已接入模型的 ID 是 GGUF 文件的完整路径，模型卡上出现「一键启动」按钮，host 用该模型拉起 `llama-server`（默认 `127.0.0.1:8080`）；顶部「本机模型服务」卡片显示运行状态、PID、当前模型与加载中状态。
- **思考等级**：每张已接入模型卡可勾选 `关 / 低 / 中 / 高 / 最高`，写入模型的 `reasoningEfforts` 与 `compat.thinkingFormat: "qwen-chat-template"`，DSH 模型菜单里出现「推理等级」。对 llama.cpp 的 Qwen 模板，这些档位只区分开 / 关思考。
- **推理进度**：`local-*` provider 会话运行期间，输入框上方显示「推理进度」卡：阶段（等待首个 token / 读提示词 / 生成回答中）、已处理 / 总提示词 token、字速与计时。提示词进度来自 llama-server 的 `/slots`，生成进度来自会话实时事件流；不改模型服务配置。
- **插件提示词白名单**：见下。
- **中英双语元数据** + 原创图标（`locale/en.json`、`locale/zh.json`、`icon.svg`）。

## 给本地模型的轻量行为

这些行为只对 provider 以 `local-` 开头的会话生效，其它 provider 完全不受影响。

- **标准模式默认 0 工具**：标准（及其它非精简）预设下，本地模型的工具集被收窄为空（另 deny 掉 `cua_run_code`）。完整的工具定义动辄数万 token，小模型常常还没回答就被拖垮。`local-chat`、`local-lite`、`chat`、`minimal` 预设保留各自定义。
- **插件提示词白名单**：`agent/pre-step` 会丢弃其它插件注入的 `<system-reminder>` 消息（技能目录、AGENTS.md 工作区指令、时间、工作目录、CUA 动态等）。默认空 = 全禁；在面板「插件提示词白名单（本地模型）」卡片中勾选要放行的来源（写入插件目录 `prompt-whitelist.json`，下一次请求生效）；勾「兜底」则放行其它未列出的来源。工具定义与系统提示词不受此项影响。
- **系统提示词**：`system-prompt/assemble` 对 `local-*` 会话清空运行时上下文（contexts）；若当前预设没有自带完整人设（complete persona），则系统提示只保留一句中性说明（`NEUTRAL_PROMPT`，见 `index.js`）；若预设自带完整人设，则原样保留其 sections。`local-chat` 预设则连这句也不发——sections 与 contexts 全为空，模型只收到对话消息本身。
- 以上配置均可在 `index.js` 中修改；默认行为针对小参数量本地模型，使用大模型时可按需调整。

## 预设

| id | 名称 | 人设 / 系统提示 | 工具 | 说明 |
| --- | --- | --- | --- | --- |
| `local-chat` | 本地轻聊 | 无（sections / contexts 全空） | 无 | 手动选择的零系统提示词对话模式，保留自动压缩 |
| `local-lite` | —（id） | 一句英文 concise local coding subagent 说明 | pwsh / read / write / edit / glob / grep | 需要本地模型动手做小任务时手动选择 |

> 插件不注册 `local_subagent` 工具，也不内置任何模型路由或提供商。所有模型由面板接入。

## 安装

要求 DSH `^0.4.0-rc.1`（见 `engines.dsh`）。旧版 DSH `^0.3.0-rc.4` 请用 v0.6.0。

**从本地目录**（开发者）：

```powershell
plugin_manager install_bundle target="link:C:/Users/you/dsh-local-subagent"
```

装完后在「插件」管理里确认 `dsh-local-subagent` 为启用状态；打开或刷新 DSH 页面，侧边栏出现「本机模型」。

## 快速上手

1. 先在本机把模型服务跑起来（任选其一）：
   - llama.cpp：`llama-server -m model.gguf -c 16384 -ngl auto --fit on --host 127.0.0.1 --port 8080 --jinja`
   - Ollama / LM Studio / vLLM：启动后监听默认端口即可。
   - 或用面板的「一键启动」：需要面板里有一张模型 ID 为该 GGUF 路径的卡片，且本机能找到 `llama-server.exe`（见下节）。
2. 打开侧边栏「本机模型」→ 面板自动扫描；在「检测到正在运行的本机模型」里点「一键接入」，或展开「添加本机模型」手填。
3. 回到对话输入框，点右下角模型选择器，选「本地 xxx」即可对话。标准模式默认不带工具、插件提示默认全禁；想要零系统提示词的纯聊天可在「模式」里选「本地轻聊」。

## llama-server 的查找顺序

`start-llama.ps1` 会用下面第一个找到的 `llama-server.exe`：

1. 脚本参数 `-Bin <path>`（面板调用时不传）
2. 环境变量 `DSH_LLAMA_BIN`
3. 插件目录下 `llama-bin.txt` 的第一行（本机配置，不随 npm 包发布；已列入 `.gitignore`）
4. `PATH` 里的 `llama-server.exe`
5. 插件目录下的 `bin\llama-server.exe` 或 `llama-server.exe`

启动参数：`-m <模型> -c <ctx> -ngl auto -t 8 -tb 8 -b 2048 -ub 512 -lm mmap --fit on --jinja --host 127.0.0.1 --port 8080 --no-warmup`；当 `ctx >= 65536` 时追加 `-ctk q8_0 -ctv q8_0 --no-kv-offload`，否则加 `-fa on`。日志在 `logs\llama-server.out.log` / `.err.log`，PID 在 `logs\llama-server.pid`。

**启动 / 停止按钮仅支持 Windows**（依赖 `powershell.exe` 与 `Get-NetTCPConnection`）；扫描、接入、思考等级在其它平台照常可用。

## 面板细节

- 端口扫描在渲染进程里直接 `fetch` 本地端口；若某服务禁止跨域（CORS），扫描不会列出它，用下方表单手填接口地址即可。
- 「已接入的本机模型」只列 baseURL 属于 localhost / 127.* / 10.* / 192.168.* / 172.16–31.* / *.local 的 provider。
- 表单字段：显示名称、模型 ID（多个用逗号或换行分隔）、接口地址（默认 `http://127.0.0.1:8080/v1`）、路由标识（可选）、上下文窗口（默认 32768）、最大输出（默认 4096）、API Key（可选，留空保存占位值 `local-key`）。
- 写入位置：`llm-pi-ai` 设置命名空间的 `providers.<route>`；API Key 写进 DSH 凭据（ref = 路由大写 + `_API_KEY`）。删除卡片只删 provider 路由，不停服务、不清凭据。
- 上下文窗口：DSH 的 pi-ai 适配器会从 contextWindow 里预留约 4096 的安全余量，**小于 8192 的 contextWindow 可能只得到 1 个输出 token**；面板与启动脚本按 ≥8192 处理。

## 不支持 Anthropic / Claude

本插件只面向 **OpenAI 兼容（`openai-completions`）** 的本机模型服务，**不支持 Anthropic**：

- `anthropic-messages` 等 Anthropic API 类型的 provider 不会出现在「已接入的本机模型」列表里，也不能在本面板里设置思考等级或删除；
- 模型 ID 含 `claude` / `anthropic` 的条目在扫描时会被忽略、手动添加时会被拒绝；
- `baseURL` 指向 Anthropic（域名或路径含 `anthropic` / `claude`）的地址同样会被拒绝接入；
- 插件不会读取、改写或删除这类 provider 的配置。

## 权限与隐私

- 只在你点击后才向**你自己填写或一键接入的本机地址**发请求；不收集、不上传遥测。
- 通过 DSH 自带的 Remote 设置 / 凭据接口写入 `llm-pi-ai` 与凭据 ref；不改 DSH 默认模型或其它配置。
- 扫描只读：`GET /v1/models`、`/api/ps`、`/api/v0/models` 等本地端口；不会主动探测公网。
- host 端在同一 DSH 服务上注册 `POST /dsh-local-subagent/api`（校验同源），用于启停 llama-server、读取状态 / 进度与提示词白名单。
- 日志写在插件目录 `logs/`（已 gitignore），含本机模型路径等本地信息，不上传。

## 常见问题

- **面板扫描不到服务**：确认服务监听 `127.0.0.1` 且提供 `/v1/models`；某些服务禁止跨域（CORS），此时用「添加本机模型」手填接口地址。
- **点「一键启动」没反应 / 启动失败**：看插件目录 `logs\llama-server.out.log` 与 `logs\llama-server.err.log`；确认 `llama-server.exe` 路径能按上面的查找顺序命中、模型 ID 是 GGUF 完整路径，且端口 8080 空闲。
- **本地模型回答被截成 1 个 token**：把模型卡的上下文窗口调到 ≥8192（推荐 16384 或更高）。
- **本地模型首轮很慢或超时**：标准预设下工具定义会撑大提示词；可用「本地轻聊」零系统提示词模式，或到白名单里放行需要的提示词来源。`logs/host.log` 里的 `assemble slim`、`pre-step`、`tools restricted` 记录可用于排查。
- **Anthropic 模型**：不支持，见上一节。

## 卸载

- 插件管理里禁用或移除 `dsh-local-subagent`。
- 面板里「删除」每张已接入模型卡，清理 `llm-pi-ai.providers` 里的 provider；凭据 ref 不自动删除。
- 停止 llama-server 后删除插件目录即可。

## 开发

- 入口：`index.js`（host：同源 API、system-prompt/assemble、agent/pre-step、agent/created）、`client.js`（Web 客户端面板）、`cordis.patch.yml`（自条目 + `local-lite`、`local-chat` 两个预设）、`start-llama.ps1` / `stop-llama.ps1`（Windows 启停）。
- 打包：`npm pack --dry-run` 查看实际发布文件；`files` 已列全部运行时文件、locale、icon 与 LICENSE。
- 许可：MIT（见 LICENSE）。

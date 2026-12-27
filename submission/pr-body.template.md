- [x] I added **one file** at `data/plugins/__OWNER____dsh-local-subagent.yml` — that single file is the whole submission.
- [x] My repo's `package.json` declares **`dsh.bundle`** (`dsh.bundle.patch: ./cordis.patch.yml`, plus `dsh.client` for the browser half).
- [ ] My repo is at least **1 day old** — created __YYYY-MM-DDTHH:MM:SSZ__.
- [x] `category: tools` — it connects local model servers and manages local agent presets.
- [x] Description states what the plugin does, no superlatives.
- [x] My repo has the `dsh-plugin` topic.

`dsh-local-subagent` adds a **本机模型** sidebar panel to DeepSeek Harness. It scans common localhost ports for OpenAI-compatible servers (llama.cpp, Ollama, vLLM, LM Studio), adds one provider per model through the normal settings service, lets you tick the thinking levels (off / low / medium / high / max) advertised in the model menu, and starts or stops `llama-server` on Windows for a saved GGUF model. It also ships two lean agent presets — `local-chat` (a tiny persona prompt with no tools) and `local-lite` (pwsh, read, write, edit, glob, grep) — so local models do not receive the full built-in system prompt and tool catalog. Runtime dependencies: none. License: MIT.

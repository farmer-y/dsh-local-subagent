# 上架 dsh-local-subagent 到 awesome-dsh-plugin

这个目录只是**模板与提交说明**，不含任何 token 或凭据。提交动作需要你的 GitHub 账号。

## 还差的三步（需要你）

1. 在 GitHub 建一个**公开**仓库：`https://github.com/<你的账号>/dsh-local-subagent`。
   - 把本目录上一级（dsh-local-subagent）的全部文件推上去，根目录就是 package.json。
   - 给仓库加 topic：`dsh-plugin`（也可顺手加 `deepseek-harness`、`llama-cpp`）。
   - 仓库必须**创建满 1 天**才能过 CI（Submission gate 会核对 repo 创建时间）。刚建好会红，等一天或先提 PR 等它自动变绿。
2. 填三个占位符：把 `submission/entry.template.yml` 里的 `__OWNER__` 全部替换成你的 GitHub 账号（区分大小写），然后**另存到** awesome-dsh-plugin 仓库的 `data/plugins/<你的账号>__dsh-local-subagent.yml`。注意 `__OWNER__` 里的下划线在文件名里保留两个 `__` 分隔符。
3. 在 https://github.com/awesome-dsh-plugin/awesome-dsh-plugin 提 PR：
   - **只加这一个文件**，不要改 README，不要动别人的条目。
   - PR 正文用 `submission/pr-body.template.md`，把 `__OWNER__` 与创建时间换成真实值；「repo ≥ 1 day」那一项建好当天不要勾，等 CI 通过即可。
   - 文件格式：`url`、`name`、`category: tools`、`description.en`、`description.zh`、可选 `icon`（GitHub 托管的位图，PNG）。描述里不要出现 `: `（英文冒号+空格），否则 YAML 需要加引号——模板已避开。

## 当前版本已做好的事

- `package.json` v0.7.0（中立通用版，去除了个人人设与路径）：`engines.dsh: ^0.4.0-rc.1`（已适配 DSH 0.4.0-rc.1），有 `dsh.bundle` + `dsh.client`、keywords 含 `dsh-plugin`、files/exports 带 locale 与 icon。
- `locale/en.json`、`locale/zh.json`：菜单元数据（meta.title / meta.description）。
- `icon.svg`（源码）与 `assets/icon-180.png`（180×180 位图，提交用的 icon 指向它）。
- `LICENSE`（MIT）、`.gitignore`。
- `README.md` 已改成中立通用版（不含个人人设卡 / 奶奶预设 / 本机路径；预设只有 local-chat 与 local-lite）。
- 插件在 0.4.0-rc.1 上已重新加载成功（logs/host.log 里的 [v15] 行）。

## 备注

- npm 发布是可选的：不发 npm 也能上列表。若以后发 npm，package.json 的 repository 字段要指回 GitHub 仓库；新包发布满 24h 才能被 `dsh plugin add` 无版本号直接装到。
- 不要提交 `logs/`、`assets/make_icon.py` 以外的本机文件；.gitignore 已排除 logs/ 与 node_modules/。
- `npm pack --dry-run` 可查看实际发布文件（v0.7.0：13 个文件，约 36.8 kB 压缩）。

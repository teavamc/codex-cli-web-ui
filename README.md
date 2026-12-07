<div align="center">

# codex-cli-web-ui

**The web UI for Codex CLI that actually looks like Codex.**

Run the OpenAI Codex CLI in your browser — same sidebar, same tool cards, same diffs, same approvals.

[![MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D20-brightgreen.svg)](https://nodejs.org)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-orange.svg)](./CONTRIBUTING.md)
[![GitHub stars](https://img.shields.io/github/stars/teavamc/codex-cli-web-ui?style=social)](https://github.com/teavamc/codex-cli-web-ui/stargazers)

<img src="./docs/screenshot.png" alt="codex-cli-web-ui" width="900" />

<sub>Sidebar · projects · threads · composer — mirroring the Codex desktop app</sub>

</div>

---

## Why another Codex UI?

Most "Codex web UIs" are multi-agent dashboards where Codex is one provider among many, or generic
chat panels with a text box. This project is different:

- **Codex-only.** No provider zoo, no agent matrix — one CLI, done well.
- **UI-faithful.** The layout follows the official Codex app: `新会话 / 置顶 / 项目 / 最近` sidebar,
  thread header, bash & diff tool cards, right-hand changes panel, composer with model and approval chips.
- **Real protocol.** It drives the actual `codex app-server` over JSON-RPC — not a reimplementation.
  Tools, approvals, sandboxing and session history behave exactly like the CLI.
- **No account, no database.** Sessions come from `~/.codex/`, settings from one JSON file.

<table>
<tr>
<td><img src="./docs/screenshot-chat.png" alt="bash tool card and streaming answer" /></td>
<td><img src="./docs/screenshot-approval.png" alt="approval card" /></td>
</tr>
<tr>
<td align="center"><sub>Bash tool cards · streaming Markdown</sub></td>
<td align="center"><sub>Approvals that actually wait for you</sub></td>
</tr>
</table>

## Features

| | |
|---|---|
| 🗂 **Codex-shaped sidebar** | 新会话 / 置顶 / 项目（分组折叠）/ 最近 |
| 💬 **Streaming chat** | Markdown, code blocks with copy, message actions |
| 🧰 **Tool cards** | bash (command + output + copy + collapse), file diff, plan, reasoning |
| 🔐 **Approvals** | `never` / `on-request` / `on-failure` / `untrusted`; pending approvals appear as cards with accept/deny |
| 🕘 **History** | browse all threads, reopen any of them with full turns |
| 🔎 **Search** | titles, working directories, and message content |
| 📁 **Projects** | pick any directory as a project; threads grouped per project |
| 📝 **Changes panel** | per-file diffs, path filter, "changes only" toggle |
| ⚙️ **Settings** | model / provider / approval policy / default cwd / theme |
| 🧩 **Sub-path friendly** | ship `server/gateway.mjs` and mount under `/codex/` behind your reverse proxy |

## Quick start

### One command (installs on first run)

```bash
npx github:teavamc/codex-cli-web-ui
```

It clones into `~/.codex-cli-web-ui`, installs dependencies, builds the frontend and starts the
server on <http://127.0.0.1:3120>.

```bash
npx github:teavamc/codex-cli-web-ui --port 4000 --cwd ~/code --update
```

<details>
<summary>China / slow GitHub? use the mirror</summary>

```bash
curl -fsSL https://gh-proxy.com/https://raw.githubusercontent.com/teavamc/codex-cli-web-ui/main/install.sh | bash

# npx 也可以加镜像
npm_config_registry=https://registry.npmmirror.com npx -y github:teavamc/codex-cli-web-ui
```
</details>

### From source

```bash
git clone https://github.com/teavamc/codex-cli-web-ui.git
cd codex-cli-web-ui
npm install
npm run build
npm start            # http://127.0.0.1:3120
```

### CLI

```text
codex-cli-web-ui [options]

  --port <n>       HTTP port              (default 3120)
  --cwd <dir>      default project dir    (default $PWD)
  --host <host>    bind host              (default 127.0.0.1)
  --data-dir <d>   settings directory     (default ~/.config/codex-cli-web)
  --update         pull + rebuild first
  --no-build       skip build step
  -h, --help       this help
```

## Requirements

- **Node.js ≥ 20**
- **`codex` CLI** on `PATH`, already configured (`~/.codex/config.toml`) — any provider works:
  OpenAI, or an OpenAI-compatible endpoint (Volcengine Ark, OpenRouter, vLLM, …)

```bash
npm install -g @openai/codex
codex --version
```

> **Tip:** `codex` must be on `PATH` (check with `which codex`). If it lives somewhere unusual, set
> `CODEX_BIN=/absolute/path/to/codex`.
>
> **Tip:** if the UI starts a thread but tools fail with a sandbox error (e.g. containers without
> user namespaces), set `sandbox_mode = "danger-full-access"` in `~/.codex/config.toml`.

## How it works

```text
┌──────────┐   HTTP/SSE   ┌───────────────────┐   stdio JSON-RPC   ┌──────────────────┐
│ browser  │ ───────────▶ │ server (:3120)    │ ─────────────────▶ │ codex app-server │
│ React    │ ◀─────────── │ REST + SSE + dist │ ◀───────────────── │ (your codex CLI) │
└──────────┘              └───────────────────┘                    └──────────────────┘
```

- `server/` — spawns `codex app-server`, speaks JSON-RPC, exposes REST + SSE, serves the built UI
- `web/` — React + Tailwind + [assistant-ui](https://github.com/assistant-ui/assistant-ui) primitives
- `protocol/` — TypeScript types generated by `codex app-server generate-ts` (the official protocol)

### Mounting under a sub-path

```bash
CODEX_CLI_WEB_PORT=3120 npm start &
CODEX_CLI_WEB_GATEWAY_PORT=3113 CODEX_CLI_WEB_PREFIX=/codex node server/gateway.mjs
# proxy https://example.com/codex/ -> 127.0.0.1:3113
```

## Configuration

| Env | Default | Description |
|---|---|---|
| `CODEX_CLI_WEB_PORT` | `3120` | HTTP port (UI + API) |
| `CODEX_CLI_WEB_HOST` | `127.0.0.1` | bind address |
| `CODEX_CLI_WEB_CWD` | `process.cwd()` | default working directory |
| `CODEX_CLI_WEB_ROOTS` | `CODEX_CLI_WEB_CWD` | roots shown in the project picker (`:` separated) |
| `CODEX_CLI_WEB_DATA_DIR` | `~/.config/codex-cli-web` | where `settings.json` is stored |
| `CODEX_CLI_WEB_STATIC` | `./web/dist` | built frontend directory |
| `CODEX_CLI_WEB_PREFIX` | `/codex` | gateway path prefix |
| `CODEX_BIN` | `codex` | Codex CLI binary |

## API

| Method | Path | Description |
|---|---|---|
| GET | `/api/health` | health + app-server status |
| GET | `/api/threads` | threads grouped by project |
| POST | `/api/threads` | create a thread (`{cwd}`) |
| GET | `/api/thread?id=` | read a thread with turns |
| GET | `/api/search?q=&deep=1` | search titles/dirs (deep: message content) |
| GET | `/api/projects/suggest` | directories for the project picker |
| POST | `/api/turns` | send a message (`{threadId, text}`) |
| POST | `/api/turns/interrupt` | stop the current turn |
| POST | `/api/approvals/:id` | approve/deny (`{decision: "accept"\|"decline"}`) |
| GET/POST | `/api/settings` | read/update settings |
| GET | `/api/events` | SSE stream (thread events + approvals) |

## Comparison

|  | codex-cli-web-ui | multi-agent dashboards | generic chat panels |
|---|---|---|---|
| Codex-only | ✅ | ❌ | ❌ |
| Looks like Codex | ✅ | ⚠️ | ❌ |
| Real `app-server` protocol | ✅ | ✅ | ❌ |
| Approvals UI | ✅ | ⚠️ | ❌ |
| No database / accounts | ✅ | ⚠️ | ❌ |
| Sub-path deploy | ✅ | ⚠️ | ⚠️ |

## Roadmap

- [ ] Thread context menu (rename / archive / delete)
- [ ] Message timestamps and turn duration
- [ ] Repo-aware changes panel (group by repository)
- [ ] Mobile layout
- [ ] Optional auth for public deployments
- [ ] i18n (English UI strings)

## Contributing

Issues and PRs are very welcome — this is a small, readable codebase on purpose.

- Read [CONTRIBUTING.md](./CONTRIBUTING.md)
- `npm run dev` gives you Vite HMR on `:3121` with the API on `:3120`
- `npm run typecheck` before pushing
- Attach a screenshot/GIF for UI changes

## Star history

If this saves you from a mediocre Codex UI, a ⭐ helps other people find it.

[![Star History Chart](https://api.star-history.com/svg?repos=teavamc/codex-cli-web-ui&type=Date)](https://star-history.com/#teavamc/codex-cli-web-ui&Date)

## License

[MIT](./LICENSE) · Codex CLI itself is Apache-2.0 and maintained by OpenAI. This project is an
independent UI and is not affiliated with OpenAI.

---

<details>
<summary>中文说明</summary>

### 这是什么

给 **OpenAI Codex CLI** 用的网页版界面，**界面按官方 Codex 复刻**：侧栏的「新会话 / 置顶 / 项目 / 最近」、
会话标题栏、bash 与 diff 工具卡片、右侧变更面板、底部 composer（模型 + 审批策略）。

底层跑的是**真实的 `codex app-server`**（JSON-RPC over stdio），不是重写，所以工具、审批、沙箱、
会话历史的行为和 CLI 完全一致。

### 一条命令跑起来

```bash
npx github:teavamc/codex-cli-web-ui
# 打开 http://127.0.0.1:3120
```

首次会自动 clone 到 `~/.codex-cli-web-ui`、装依赖、构建前端。

### 从源码

```bash
git clone https://github.com/teavamc/codex-cli-web-ui.git
cd codex-cli-web-ui
npm install && npm run build && npm start
```

### 挂到子路径

```bash
CODEX_CLI_WEB_PORT=3120 npm start &
CODEX_CLI_WEB_GATEWAY_PORT=3113 CODEX_CLI_WEB_PREFIX=/codex node server/gateway.mjs
```

然后把 `/codex/` 反代到 `127.0.0.1:3113`。

### 配置

见上面的环境变量表；设置（模型 / provider / 审批策略 / 默认目录 / 主题）在界面里改，
存在 `~/.config/codex-cli-web/settings.json`。

### 注意

- 会话文件由 Codex 自己管理（`~/.codex/sessions/`），本项目只做展示
- 容器里没有 user namespace 时，bubblewrap 起不来，需要在 `~/.codex/config.toml` 配
  `sandbox_mode = "danger-full-access"`
- 本项目不直接连模型，所有推理走你的 Codex 配置

### 欢迎 PR

代码量很小、结构清晰，issue / PR 都欢迎。UI 改动请附截图。

</details>

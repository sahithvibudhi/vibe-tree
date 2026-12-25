# VibeTree Architecture

## Overview

VibeTree runs AI coding agents in parallel git worktrees. It is a pnpm + Turborepo monorepo with one architectural rule: desktop and web share the same backend. The Express/WebSocket server in `packages/server-core` is embedded by the Electron main process (bound to 127.0.0.1 with a per-launch token) and run standalone by `apps/server` for browser and phone clients.

## Directory structure

```
vibe-tree/
  apps/
    desktop/        Electron app; embeds the server on loopback
    web/            React PWA; connects to a remote server
    server/         Standalone server CLI (port discovery, QR pairing,
                    optional static serving of the built web app)
  packages/
    core/           Shared logic: git operations, worktree hooks,
                    ShellSessionManager (PTY sessions + scrollback buffers),
                    WebSocketAdapter, types
    server-core/    createVibeTreeServer(): Express + ws router, REST API,
                    AuthService, typed config
    ui/             Shared xterm Terminal component
    auth/           Login page and auth context for the web app
  scripts/          Maintenance scripts (fix-electron, docker-deploy)
```

## The unified backend

```
                      +---------------------------+
   Desktop renderer   |  packages/server-core     |   Web / PWA client
   (React + xterm)    |  Express + WebSocket      |   (React + xterm)
        |             |  ShellManager             |        |
        |  WebSocket  |  AuthService              |  WebSocket
        +------------>+  git + hooks (core)       +<-------+
                      +------------+--------------+
                                   |
                         ShellSessionManager (core)
                         one PTY per worktree+terminal,
                         output buffered for replay
```

- **Transport**: all shell and git traffic uses one WebSocket protocol (`shell:*`, `git:*` messages). The shared client is `WebSocketAdapter` in `packages/core`, used verbatim by both the desktop renderer and the web app.
- **Desktop embedding**: `apps/desktop/src/main/embedded-server.ts` starts the server on an ephemeral loopback port with a random token; the renderer fetches the endpoint over a single IPC call (`server:get-endpoint`) and connects.
- **Electron IPC** is reserved for native OS concerns: dialogs, notifications, theme, IDE launching, settings files, menu events, and diagnostics.

## Terminal session lifecycle

`ShellSessionManager` (singleton in `packages/core`) owns all PTYs:

- Session IDs are deterministic per `worktreePath + terminalId`, so a reconnecting client resumes its session instead of spawning a duplicate shell.
- Output is buffered (bounded, ~100KB) from the moment the PTY starts, even while no client is attached.
- A client disconnect (page reload, network blip, window close) only detaches that connection's listeners; the session keeps running.
- On reattach, the `shell:start` response carries the buffered scrollback; clients restore it when their local serialized snapshot is cold.
- The standalone server reaps sessions idle beyond `SESSION_IDLE_TIMEOUT_MS` (default 24h); the desktop keeps sessions until quit.

## Worktree lifecycle hooks

`packages/core/src/utils/worktree-hooks.ts` runs per-project executable scripts (`.vibetree/hooks/post-create`, `.vibetree/hooks/pre-remove`) around `git worktree add`/`remove`. Because hooks run inside the core git functions, every platform gets them through the shared server. Failure warns but never blocks; output is captured and surfaced in the UI.

## Agent reporting

Agents tell VibeTree what they are doing through their own hooks, so the app does not have to guess from terminal output. The code lives in `packages/server-core/src/agents`.

| Agent       | What connecting adds                     | Approvals | Questions | Token counts from |
| ----------- | ---------------------------------------- | --------- | --------- | ----------------- |
| Claude Code | hooks in `~/.claude/settings.json`       | yes       | yes       | transcript        |
| Codex       | hooks in `~/.codex/hooks.json`           | yes       | no        | session file      |
| OpenCode    | `~/.config/opencode/plugins/vibetree.js` | yes       | yes       | plugin            |
| Pi          | `~/.pi/agent/extensions/vibetree.js`     | none      | no        | extension         |

- **Connecting** (`agent:set-connected`) changes the file in the table and what handoffs need (below), and disconnecting takes only VibeTree's part out. Hooks run `~/.vibetree/agent-hooks/report.sh`; plugins report by themselves. Both post to `POST /api/agent-reports/:agent`. Connections made by an older version are refreshed when the server starts.
- **Handoffs** carry what hooks cannot know. Connecting also adds a small MCP server (`~/.vibetree/agent-hooks/mcp.sh`, a relay to `POST /api/agent-reports/mcp/:agent`) and a `vibetree` skill that says when to use it. `request_review` and `draft_message` fill the list behind `agent:list-handoffs`, which is kept in `~/.vibetree/handoffs.json` until the user dismisses an entry. `report_status` sets the session's headline. Claude Code gets the server in `~/.claude.json`, Codex in `~/.codex/config.toml`; the OpenCode plugin and Pi extension register it themselves. Its tools are allowed in advance.
- **Codex asks the user to trust new hooks** the next time it starts, and again whenever they change.
- **Finding the server**: terminals opened by VibeTree carry the address and a token in their environment. Agents started elsewhere read them from `~/.vibetree/agent-hooks/endpoint`, which exists only while the server runs.
- **Report tokens** can only report. Each one names its terminal, which ties the agent to it.
- **`AgentAdapter`** translates one agent's payloads into shared events. `AgentSessionStore` applies them and broadcasts `agent:sessions-changed`.
- **Steps** come from the list an agent keeps for itself: `TaskCreate`/`TaskUpdate` calls in Claude Code, `update_plan` in Codex and `todo.updated` in OpenCode. `steps.ts` turns them into one shape. Claude Code and Codex leave these tools out by default on current versions, so `catalog.ts` switches them on for the agents that tasks start. Pi has no such list.
- **Turns**: each message to an agent starts an `AgentTurn` with its prompt, steps and reply. An unfinished list carries over to the next turn. `TaskHistory` keeps the turns of each task in `task-history/<task id>.json` next to `tasks.json`, served by `task:history`.
- **Approvals and questions** hold the hook's request open. The user can answer in VibeTree (`agent:answer`) or in the terminal, and whichever comes first wins. Codex hides its own prompt until its hook returns, so VibeTree holds a Codex request only in its own terminals, and `ask-in-terminal` hands it back.

Sessions are kept in memory; only a task's turns are saved. Terminals whose agent does not report still use output detection (`AgentStateTracker`).

## Authentication

Off by default. `packages/server-core/src/config.ts` is the single typed source of configuration (a future in-app password setup only has to write here). Modes:

- **Embedded (desktop)**: loopback + static per-launch token, required on every API request and WebSocket connection.
- **Open (default standalone)**: unauthenticated; the server warns when bound to 0.0.0.0.
- **Password**: `AUTH_REQUIRED=true` + `VIBETREE_USERNAME`/`VIBETREE_PASSWORD`; the web app shows a login page and uses session tokens.
- **QR device pairing**: short-lived tokens exchanged for 7-day JWTs. Creating one requires being signed in.

The standalone server also checks the `Origin` header (`packages/server-core/src/auth/origin.ts`): browsers may connect only from the server's own hostname, or from an origin listed in `VIBETREE_ALLOWED_ORIGINS`.

## Testing

- **Unit (vitest)**: core (git parsing, session manager, buffers, hooks), server-core (config, WebSocket API integration with a mock PTY), desktop (renderer logic, main-process managers), ui.
- **E2E (Playwright)**: desktop suite drives the real Electron app; web suite runs a real server plus the production PWA build and proves the reload-with-scrollback flow end to end.
- CI runs lint, typecheck, unit tests, platform builds, and both e2e suites.

## Build

- `packages/core`, `ui`, `auth`: esbuild bundles (`build.js`), tsc for declarations
- `packages/server-core`, `apps/server`: tsc (CommonJS)
- `apps/desktop`: Vite renderer + tsc main/preload, packaged by electron-builder
- `apps/web`: Vite + vite-plugin-pwa (manifest, service worker, offline shell)

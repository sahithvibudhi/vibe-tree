<div align="center">
  <img src="assets/icons/VibeTree.png" alt="" width="112" height="112">

# VibeTree

**One screen for all your coding agents.**

VibeTree shows what's waiting on you across Claude Code, Codex, OpenCode and Pi.<br>
Each task runs in its own git worktree.

[![Release](https://img.shields.io/github/v/release/sahithvibudhi/vibe-tree)](https://github.com/sahithvibudhi/vibe-tree/releases)
[![CI](https://github.com/sahithvibudhi/vibe-tree/actions/workflows/ci.yml/badge.svg)](https://github.com/sahithvibudhi/vibe-tree/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

[Download](https://github.com/sahithvibudhi/vibe-tree/releases/latest) · [Docs](https://sahithvibudhi.github.io/vibe-tree/docs/) · [Website](https://sahithvibudhi.github.io/vibe-tree/) · [Changelog](CHANGELOG.md)

</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/v0.3.0/tasks-question-dark.png">
  <img src="docs/screenshots/v0.3.0/tasks-approve-light.png" alt="The Tasks screen. Three tasks need you, one is working and two are saved for later. The open task is waiting for an answer.">
</picture>

Running several agents usually means checking several terminals to find the one that stopped to ask something. VibeTree puts their work in one list, with the tasks that need you at the top.

## How it works

1. **Write down what should get done.** One task per line. Pick a project and an agent, then start the tasks or save them for later.
2. **Each task gets its own branch, worktree and terminal.** Agents don't touch each other's files or your checkout.
3. **Answer when you're needed.** Allow a command, answer a question or send the next step from the task. The agent's real terminal is one click away.
4. **Review the changes.** See everything on the branch since it left its base, then mark the task done.

![The Changes screen, with a split diff of everything on the branch since main](docs/screenshots/v0.3.0/changes-light.png)

## Install

### macOS

Download the dmg for Apple Silicon (`arm64`) or Intel (`x64`) from the [latest release](https://github.com/sahithvibudhi/vibe-tree/releases/latest), or use Homebrew:

```bash
brew install --cask sahithvibudhi/tap/vibetree
```

The app isn't notarized by Apple yet, so macOS blocks it the first time. Try to open it once, then go to **System Settings > Privacy & Security** and click **Open Anyway**. If macOS says the app is damaged instead, remove the download flag and open it again:

```bash
xattr -dr com.apple.quarantine /Applications/VibeTree.app
```

### Windows and Linux

Download the Setup exe, AppImage or deb from the [latest release](https://github.com/sahithvibudhi/vibe-tree/releases/latest).

You also need git and at least one agent installed.

## Agents

VibeTree starts tasks with the agents below. Connect an agent when VibeTree offers to, and it reports its status and token usage, and can hand you pull requests to review and messages to send.

| Agent       | Allow or deny from Tasks | Answer questions from Tasks |
| ----------- | ------------------------ | --------------------------- |
| Claude Code | Yes                      | Yes                         |
| OpenCode    | Yes                      | Yes                         |
| Codex       | Yes                      | In its terminal             |
| Pi          | Doesn't ask              | In its terminal             |

Connecting adds hooks or a plugin to the agent's own settings. Codex asks you to trust the hooks the next time it starts.

Gemini CLI, Aider and any other terminal program also work: open a worktree and run them in its terminal. They don't appear in Tasks.

## Desktop and web

The desktop app is the full experience. You can also run the server on the machine that has your code and open it from a browser or your phone:

```bash
git clone https://github.com/sahithvibudhi/vibe-tree && cd vibe-tree
pnpm install && pnpm build
pnpm start:server
```

|                                                | Desktop | Web     |
| ---------------------------------------------- | ------- | ------- |
| Tasks, and answering agents from them          | Yes     | Not yet |
| Worktrees with terminals that survive a reload | Yes     | Yes     |
| Changes, with unified and split diffs          | Yes     | Yes     |
| Send the agent a note from a line of the diff  | Not yet | Yes     |
| Preview your dev server beside the terminal    | Not yet | Yes     |

The server prints its address and a QR code for your phone. Anyone on your network can open it until you [turn on a login](https://sahithvibudhi.github.io/vibe-tree/docs/server.html).

## Worktree hooks

Executable scripts in your repository, using the same trust model as git hooks:

```bash
mkdir -p .vibetree/hooks
printf '#!/bin/sh\nnpm install\n' > .vibetree/hooks/post-create
chmod +x .vibetree/hooks/post-create
```

`post-create` runs in each new worktree; `pre-remove` runs before deletion and can never block it. See the [hooks docs](https://sahithvibudhi.github.io/vibe-tree/docs/hooks.html) for environment variables and examples.

## Security

- The desktop app runs its server on 127.0.0.1 with a new token each launch, so nothing is exposed to your network.
- The standalone server listens on your network so phones can reach it, and warns you when it has no login. Set `AUTH_REQUIRED=true`, `VIBETREE_USERNAME` and `VIBETREE_PASSWORD` to require one. See the [configuration docs](https://sahithvibudhi.github.io/vibe-tree/docs/config.html).

## Development

```bash
pnpm install
pnpm dev:desktop   # desktop app
pnpm dev:all       # server + web
pnpm test:run      # unit tests
pnpm --filter @vibetree/desktop test:e2e   # desktop e2e (Playwright)
pnpm --filter @vibetree/web test:e2e       # web e2e (Playwright)
pnpm typecheck && pnpm lint
```

Repo layout and design decisions live in [ARCHITECTURE.md](ARCHITECTURE.md).

## License

MIT. See [LICENSE](LICENSE).

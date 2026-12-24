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

![VibeTree running four Claude Code tasks: starting them, answering a question, allowing a command, then a terminal, a diff and the finished count](docs/screenshots/readme/demo.gif)

<p align="center"><sub>Four real Claude Code sessions, with the waiting cut out.</sub></p>

Give each agent a task and carry on. VibeTree keeps every task in one list and puts the ones that need you at the top.

- **Start several tasks at once.** One line per task. Each gets its own branch, worktree and terminal, so agents never touch each other's files or your checkout.
- **Answer from the list.** Allow a command or answer a question without looking for the right terminal.
- **Review the whole branch.** Open the terminal or read every change since it left main, then mark the task done.
- **See what got finished.** Tasks counts what you completed today.

| Answer from Tasks                                                                                    | Review the changes                                                              |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| ![Claude Code asks whether to refund or credit a removed seat](docs/screenshots/readme/question.png) | ![The diff of the webhook task since main](docs/screenshots/readme/changes.png) |

## Install

Download VibeTree for macOS, Windows or Linux from the [latest release](https://github.com/sahithvibudhi/vibe-tree/releases/latest). On a Mac you can also use Homebrew:

```bash
brew install --cask sahithvibudhi/tap/vibetree
```

You need git and at least one agent installed.

**macOS blocks the first launch** because the app isn't notarized by Apple yet. Try to open it once, then click **Open Anyway** in System Settings > Privacy & Security. If it says the app is damaged, run `xattr -dr com.apple.quarantine /Applications/VibeTree.app`.

## Agents

Tasks can start Claude Code, Codex, OpenCode and Pi. You can allow commands from Tasks for all of them except Pi, which doesn't ask, and answer questions for Claude Code and OpenCode. Codex and Pi ask theirs in the terminal.

Any other terminal agent, such as Gemini CLI or Aider, runs in a worktree's terminal but doesn't appear in Tasks.

## Browser and phone

Run the server where your code is, then open the address or QR code it prints. You get worktrees, terminals and diffs. Tasks is only in the desktop app for now.

```bash
git clone https://github.com/sahithvibudhi/vibe-tree && cd vibe-tree
pnpm install && pnpm build && pnpm start:server
```

Anyone on your network can open it until you [turn on a login](https://sahithvibudhi.github.io/vibe-tree/docs/server.html).

## More

- [Worktree hooks](https://sahithvibudhi.github.io/vibe-tree/docs/hooks.html): run your own script when a worktree is created or removed
- [Command line](https://sahithvibudhi.github.io/vibe-tree/docs/cli.html) and [configuration](https://sahithvibudhi.github.io/vibe-tree/docs/config.html)
- [Architecture](ARCHITECTURE.md) and [contributing](CONTRIBUTING.md)

## Development

```bash
pnpm install
pnpm dev:desktop   # desktop app
pnpm dev:all       # server and web app
pnpm test:run && pnpm typecheck && pnpm lint
```

## Telemetry

The desktop app asks once whether it may share anonymous usage, and sends nothing unless you agree. See [what is sent and how to turn it off](https://sahithvibudhi.github.io/vibe-tree/docs/telemetry.html).

## License

MIT. See [LICENSE](LICENSE).

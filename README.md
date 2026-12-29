<div align="center">
  <img src="assets/icons/VibeTree.png" alt="" width="112" height="112">

# VibeTree

**Run coding agents in parallel. See which one needs you.**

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

**Let your agent do it.** Paste this into Claude Code, Codex, OpenCode, Pi or any agent that can run commands on your computer:

```text
Install VibeTree on this computer for me. It's a free, open source desktop app that shows all my coding agents on one screen: https://github.com/sahithvibudhi/vibe-tree

1. Check that git is installed. If VibeTree is already installed, tell me its version and ask before you replace it.

2. On a Mac with Homebrew, run:
   brew install --cask sahithvibudhi/tap/vibetree

   Otherwise, download the right file from
https://github.com/sahithvibudhi/vibe-tree/releases/latest
   and check its SHA-256 against the one GitHub lists for it.
   - Mac: the arm64 .dmg for Apple silicon, x64 for Intel
   - Windows: the Setup .exe
   - Linux (x86-64 only): the .deb, or the .AppImage

3. Open VibeTree. It isn't notarized by Apple yet, so a Mac may block it the first time. If so, tell me to click Open Anyway in System Settings > Privacy & Security. Let me do that myself, and don't turn off any protection.

4. Tell me which of these agents I have: Claude Code, Codex, OpenCode, Pi. Then tell me to open a git project in VibeTree and start a task.

Ask me before you use sudo, and don't change any other settings.
```

**Or do it yourself.** Download VibeTree for macOS, Windows or Linux from the [latest release](https://github.com/sahithvibudhi/vibe-tree/releases/latest). On a Mac you can also use Homebrew:

```bash
brew install --cask sahithvibudhi/tap/vibetree
```

You need git and at least one agent installed.

**macOS blocks the first launch** because the app isn't notarized by Apple yet. Try to open it once, then click **Open Anyway** in System Settings > Privacy & Security.

## Agents

Tasks can start Claude Code, Codex, OpenCode and Pi. You can allow commands from Tasks for all of them except Pi, which doesn't ask, and answer questions for Claude Code and OpenCode. Codex and Pi ask theirs in the terminal.

Any other terminal agent, such as Gemini CLI or Aider, runs in a worktree's terminal but doesn't appear in Tasks.

Not sure you need it? See [when to use VibeTree, and when to use something else](https://sahithvibudhi.github.io/vibe-tree/docs/compare.html).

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

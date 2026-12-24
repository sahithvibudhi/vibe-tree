# Contributing to VibeTree

Bug reports, ideas and pull requests are all welcome, from a typo to a whole feature.

## Report a bug or suggest something

[Open an issue](https://github.com/sahithvibudhi/vibe-tree/issues/new). For a bug, include:

- your operating system, VibeTree version and the agent you were using
- the steps that led to it
- what you expected, and what happened instead

## Find something to work on

Pick anything from the [open issues](https://github.com/sahithvibudhi/vibe-tree/issues), and comment on it so that nobody else starts the same thing. For a large change, open an issue first so we can agree on the approach.

## Set up the project

You need git, Node.js 22 and pnpm 8.

```bash
git clone https://github.com/sahithvibudhi/vibe-tree && cd vibe-tree
pnpm install
pnpm dev:desktop   # desktop app
pnpm dev:all       # server and web app
```

If the desktop app doesn't start, run `pnpm fix:electron`. [ARCHITECTURE.md](ARCHITECTURE.md) explains how the parts fit together.

| Folder                          | What it holds                              |
| ------------------------------- | ------------------------------------------ |
| `apps/desktop`                  | The desktop app                            |
| `apps/web`, `apps/server`       | The browser app and the server it talks to |
| `packages/ui`                   | Screens and components the apps share      |
| `packages/core`, `server-core`  | Git, worktrees, terminals and agents       |
| `packages/cli`, `packages/auth` | The command line client and login          |
| `apps/site`                     | The website and docs                       |

## Send a pull request

1. Fork the repository and create a branch from `main`.
2. Make your change, with a test if it changes behaviour.
3. Run `pnpm build:deps && pnpm test:run && pnpm typecheck && pnpm lint`.
4. Open the pull request. Say what changed and why, and add a screenshot if it's visible.

VibeTree is under the [MIT License](LICENSE), and so is anything you contribute.

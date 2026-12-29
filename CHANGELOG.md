# Changelog

All notable changes to this project will be documented in this file.

## [Unreleased]

### Added
- Tasks show each step on the agent's own list, and how many are done, for Claude Code, Codex and OpenCode
- Tasks keep their history: what you asked, which steps got done and what the agent replied, also after a restart

### Changed
- Tasks format what agents write: replies, plans and review summaries show headings, lists, tables, code and links
- Tasks are listed under their project, with what needs you first. Projects fold, and finished tasks are tucked away under each one
- Before you remove a worktree, the app says how many uncommitted changes would be lost
- `vibetree worktrees remove` refuses to discard uncommitted changes unless you add `--force`

### Fixed
- Removing a worktree no longer deletes a branch whose commits aren't merged or pushed. The branch is kept, and the app and the command line say so

## [0.4.0] - 2026-12-24

### Added
- The desktop app asks once whether it may share anonymous usage: active minutes, terminals open, app version and system. Nothing is sent unless you agree. Turn it off in Settings, which sends one last "turned off" event, or with `VIBETREE_TELEMETRY=0` or `DO_NOT_TRACK=1`
- A Settings page on every system, opened from the gear in the title bar or with Cmd/Ctrl+Comma
- Settings shows which agents are connected, and connects, repairs or disconnects them
- Settings shows whether GitHub is signed in, and signs you in from the app
- Choose stacked or side-by-side diffs in Settings, with a live preview
- Choose the default agent for new tasks, and a light, dark or system theme

### Changed
- Terminal, notification and other settings moved from separate windows to the Settings page
- The Mac installer window has a VibeTree background

### Fixed
- macOS no longer says that a downloaded VibeTree is damaged
- The desktop app has its own icon instead of Electron's
- Reviews and messages from agents show on their task when the project was opened through a symlink

## [0.3.0] - 2026-12-24

### Added
- Tasks: the desktop app opens on one list of work across projects and agents. Each task gets its own branch, worktree and agent
- Answer approvals and questions from a task instead of the terminal, once the agent is connected
- Approvals for file edits show the added and removed lines
- Tasks show when Claude Code asks whether to trust a folder
- Claude Code, Codex, OpenCode and Pi can report their status and token usage to VibeTree
- Connected agents can hand over pull requests and messages for you to review
- The Changes screen shows everything since a branch left its base, including commits and new files, and follows edits as they happen
- Unified and split diffs
- Send the agent a note from a line of the diff (web app only)
- A coconut that shows how your tasks are going
- A day card with the tasks you finished, which you can copy as an image
- Optional sounds when a task starts, needs you or is done, off by default
- A starting page that connects your agents, opens a project and starts a first task
- The desktop app reopens your projects on launch

### Changed
- New look for the desktop and web apps, in light and dark, with new fonts and a branch graph in the worktree list
- The Linux app's executable is now called `vibetree-desktop`

### Fixed
- A new task's terminal opens on the agent, without the shell's greeting or a garbled launch command
- The packaged desktop app no longer crashes on launch because of missing dependencies
- The Intel Mac app starts. It used to contain a terminal module for Apple Silicon only
- Quitting twice while terminals are closing no longer crashes the app
- Pressing Enter restarts a terminal whose shell has exited
- Spaces around a new branch name are ignored
- Git errors show only the reason
- Project tabs in the web app scroll on phones
- Opening a folder that is not a git repository says so instead of leaving an empty project
- The Linux app is built on Ubuntu 22.04, so it runs on older distributions

### Security
- Tightened which clients can connect to the server

### Upgrade notes
- If you host the web app on a different hostname from the server, set `VIBETREE_ALLOWED_ORIGINS` on the server to the web app's origin

## [0.0.2] - 2025-08-03

### Added
- Delete button for Git worktrees in the UI
- Automatic cleanup of associated branches when removing worktrees
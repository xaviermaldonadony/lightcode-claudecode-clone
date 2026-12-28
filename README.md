# Light Code

**A small AI coding agent that lives in your terminal.**

Light Code is a Claude Code-inspired agent built from scratch in TypeScript. Describe what you want, and it explores your project, plans the work, edits files and runs commands, asking before it changes anything.

There are no flags to learn. Just write what you want, like any prompt:

```
Add a dark mode setting to my app
```

## Features

- **Two modes.** **Build** gets the work done. **Plan** is read-only: it explores and proposes. Switch with `Shift+Tab`.
- **You stay in control.** Reading and searching run automatically. Every file change and shell command waits for your approval.
- **Confined file access.** File tools can't leave the directory you started in, even through symlinks.
- **Saved sessions.** Conversations, run status and token usage are stored in Postgres.
- **Streaming terminal UI**, built with React and OpenTUI.

## How it works

```
┌────────────── your machine ──────────────┐        ┌──────── server ────────┐
│  CLI (OpenTUI + React)                   │ prompt │  Hono API              │
│  • chat UI and approvals                 │ ─────▶ │  • agent and prompt    │ ──▶ Claude
│  • runs the tools in your project        │ ◀───── │  • session history     │ ──▶ Postgres
└──────────────────────────────────────────┘ stream └────────────────────────┘
```

The server decides *what* to do, and the CLI does it. Tool calls stream to the CLI, which runs them locally and sends back the results. The server never touches your files, and your API key stays on the server.

## Getting started

You need [Bun](https://bun.sh) 1.4+, a running PostgreSQL, and an [Anthropic API key](https://platform.claude.com).

```sh
git clone https://github.com/xaviermaldonadony/lightcode-claudecode-clone.git
cd lightcode-claudecode-clone
bun install

# Set ANTHROPIC_API_KEY and DATABASE_URL in this file
cp apps/server/.env.example apps/server/.env

# Create the database tables
bun db:push
```

Then start the server and the CLI in separate terminals:

```sh
bun dev:server
bun dev:cli
```

`bun dev:cli` works inside `apps/cli`. To use Light Code on another project, start the CLI from that project's directory:

```sh
cd ~/my-project
bun run /path/to/lightcode-claudecode-clone/apps/cli/src/index.tsx
```

The CLI connects to `http://localhost:3000` unless `SERVER_URL` is set.

> [!WARNING]
> The API has no authentication yet, so keep the server on a machine and network you trust. Approved shell commands run with your user's permissions and are not confined to the project.

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| `Enter` | Send the prompt, or approve a pending tool |
| `Esc` | Refuse a pending tool, or stop the reply |
| `Shift+Tab` | Switch between **Build** and **Plan** |
| `Shift+Enter`, `Alt+Enter`, `Ctrl+J` | New line (`Shift+Enter` needs a terminal with the Kitty keyboard protocol) |

## Tools

| Tool | What it does | Approval | In **Plan** |
| --- | --- | :---: | :---: |
| `read_file` | Read a text file | auto | ✓ |
| `list_dir` | List a directory | auto | ✓ |
| `glob` | Find files by pattern | auto | ✓ |
| `grep` | Search file contents | auto | ✓ |
| `write_file` | Create or overwrite a file | ask | |
| `edit_file` | Replace text in a file | ask | |
| `bash` | Run a shell command (30s timeout) | ask | |

## Project structure

```
apps/
  cli/      Terminal UI
  server/   Hono API and session storage
packages/
  ai/       Agent, tools, modes and chat hook
  db/       Prisma schema and client
  shared/   Small helpers shared by the apps
```

The model is set in [`packages/ai/src/model.ts`](packages/ai/src/model.ts) (currently Claude Haiku 5.5).

## Development

| Command | Purpose |
| --- | --- |
| `bun run typecheck` | Type-check every package |
| `cd packages/ai && bun test` | Run the tests |
| `bun db:push` | Apply schema changes and regenerate the client |
| `bun db:studio` | Browse the database |
| `bun db:reset` | Recreate the database (**deletes all data**) |

Conventions, and the steps for adding a tool or mode, are in [AGENTS.md](AGENTS.md).

---

<sub>A personal project, not affiliated with or endorsed by Anthropic.</sub>

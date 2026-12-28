# Agent Guide

Bun monorepo: use Bun only, not npm, yarn, or pnpm. Scripts are in the root and per-app `package.json`.

## Validation (all apps)
- Parse untrusted or untyped data with a Zod schema instead of casting with `as`: route state, server responses, env vars, JSON, CLI args.
- Derive types from schemas with `z.infer<typeof schema>`; don't hand-write a matching type.
- Use `safeParse` where a fallback UI or default makes sense, `parse` where invalid data is a bug.
- Name schemas `<thing>Schema` (camelCase) and their types `<Thing>` (PascalCase).

## Packages (`packages/`)
- `packages/shared` (`@lightcode/shared`) holds only code shared by apps. Keep it minimal: small pure helpers and types, no build step.
- Export from `src/index.ts`; the package is consumed as TypeScript source.
- `packages/ai` (`@lightcode/ai`) holds all AI code: tools, agent, system prompt, chat request schemas and the chat hook (see AI). Apps keep only UI, HTTP and database code.
- Add code to `shared` only when two or more apps need it. Keep single-app code in the app.
- Apps depend on it with `"@lightcode/shared": "workspace:*"`. Use `import type` for types.

### AI (`packages/ai`)
- Three entry points:
  - `@lightcode/ai` → `src/index.ts`: tool definitions, `CodingMessage`, and the chat request schemas (`protocol.ts`). Safe to import anywhere.
  - `@lightcode/ai/server` → `src/server/`: the agent, system prompt, `prepareMessages` (applies a request to the stored history) and `streamReply` (runs the agent, streams the response). **Server only**; no Hono or database code here.
  - `@lightcode/ai/client` → `src/client/`: `useCodingChat` (transport, tool runner, approvals) and `summarizeToolCall` (one-line label for the UI). **CLI only**; no OpenTUI or Hono code here.
- The server is hosted and must never load code that runs on the user's machine (`client/`, `execute.ts`, `executors.ts`); `src/boundary.test.ts` follows the imports and enforces this.
- Each tool is a folder in `src/tools/`: `definition.ts` (name, description, `approval` and Zod input schema, `defineTool`) and `execute.ts` (the code that runs, `defineExecutor`). A definition never imports from an `execute.ts`.
- The agent gets `toolDefinitions` without `execute`; the CLI runs the calls via `onToolCall` and sends the results back.
- `approval` is set in `definition.ts`: `'ask'` waits for the user (Enter runs, Esc refuses), `'auto'` runs at once. The system prompt lists the `'ask'` tools from there, so never name them by hand. The approval UI stays in the CLI.
- Every file path goes through `Workspace.resolve` (`tools/lib/workspace.ts`), which keeps the agent inside the directory the CLI started in (symlinks included). Never read or write a path without it.
- `bash` can't be confined by a path check; its control is always asking, plus a minimal env and a timeout. It runs in its own process group so Esc and the timeout also stop its child processes.
- `ai` is pinned to the same exact version in `packages/ai`, `apps/server` and `apps/cli`. Bump all together, with `@ai-sdk/*`.
- Tests: `bun test` in `packages/ai`.

#### Add a tool
Example: `delete_files` (snake_case name, kebab-case folder). Paths are in `packages/ai/src/tools/`; the apps need no changes.
1. `delete-files/definition.ts`: `defineTool({ name, description, approval, inputSchema })`.
2. `registry.ts`: add `delete_files: deleteFiles`. `executors.ts` shows a type error until step 4.
3. `delete-files/execute.ts`: `defineExecutor(definition, { summary, execute })`.
4. `executors.ts`: add `delete_files: deleteFiles`.
5. If the tool is read-only, add it to `plan` in `src/modes.ts`. `build` gets every tool by itself.
6. Run `bun run typecheck` from the root and `bun test` in `packages/ai`. Bun doesn't check types when it runs or builds, so these are what catch a missed step.

#### Modes
- A mode (`build`, `plan`) is a set of tools plus system prompt rules. `packages/ai/src/modes.ts` is the only list: the `Mode` type, `modeSchema`, the Shift+Tab order and the prompt all come from it, so never list mode names elsewhere.
- `tools` is an allowlist. `plan` is read-only: no `bash`, and no tool that changes anything.
- The mode is enforced twice: the agent only declares the mode's tools (`activeTools`), and the CLI's tool runner refuses any other call.
- `useCodingChat` fixes the mode per turn in `send(text, mode)`, tool results included. Shift+Tab only changes the next message.
- The server saves each user message's mode as a `data-mode` part (`server/mode-part.ts`) and shows it to the model, so it knows which mode earlier turns ran in.
- Validate stored history against all `toolDefinitions`, not the mode's: earlier turns may have used other tools.
- Add a mode: an entry in `modes`, and a color in `apps/cli/src/components/mode-indicator.tsx` (a type error until then).

### Database (`packages/db`, `@lightcode/db`)
- Holds the Prisma schema and client (the exception to "no deps"). Run `bun db:push` from the root after editing `prisma/schema.prisma`; it updates the local database and regenerates the client.
- No migration files during initial development. Before the first deploy, or once data must be kept, switch to `prisma migrate` with one fresh initial migration.
- Prisma is pinned to 7.x. npm's `latest` is Prisma 8, which has a different API, so always install with an exact version.
- The package reads no env vars itself: the server passes `DATABASE_URL` (from `apps/server/.env`) to `createDb()` in `apps/server/src/db.ts`. Use that `db`; don't create other clients.
- `Message.parts` stays `json`, not `jsonb`: `jsonb` reorders keys, which causes prompt cache misses.
- The CLI may only `import type` from it. Row types have `Date` fields and untyped `parts`, so for API data use `UIMessage` and the Hono RPC types instead.

## CLI (`apps/cli`)
- Built with OpenTUI (React). Invoke the `opentui` skill before any UI, layout, keyboard or TUI-testing work.
- Never call `process.exit()`; it leaves the terminal broken. Use `renderer.destroy()`.
- Structure `src/` by type: `screens/`, `components/`, `routes/`. `index.tsx` only creates the renderer and renders `RouterProvider`.
- Name files in kebab-case with matching PascalCase exports (`home-header.tsx` → `HomeHeader`).
- Name screens `<name>-screen.tsx` and prefix their components with the screen name (`chat-message.tsx`). Components used by several screens get no prefix (`prompt-input.tsx`).

### Routing (`react-router` v8, memory router)
- `src/routes/`: `router.tsx` (route table), `paths.ts` (path constants), `commands.ts` (slash commands → paths).
- Add a screen: a path in `paths.ts`, a route in `router.tsx`, optionally a command in `commands.ts`.
- Navigate with `navigate(paths.x)`, never raw strings. For paths with params use `generatePath(paths.session, { id })`, and read params with `schema.safeParse(useParams())`. Pass data via `navigate(path, { state })`; the target screen exports a Zod schema (`chatStateSchema`) and its inferred type (`ChatState`), and reads state with `schema.safeParse(useLocation().state)`, never an `as` cast.
- Text inputs hold focus, so global keys use Esc or modifiers, not bare letters.

### Server calls
- `hono` is pinned to the same exact version in `apps/server` and `apps/cli` (no `latest`): RPC types break when the two resolve different versions. Bump both together.
- Call the server only through the typed Hono RPC client (`hc<AppType>`) in `src/lib/client.ts`, never raw `fetch`. Add one helper there per endpoint.
- When a library makes the request itself (e.g. AI SDK `useChat` via `DefaultChatTransport`), export a URL helper from `client.ts` built via RPC (`client.api.x[':id'].y.$url({ param: { id } }).toString()`, e.g. `sessionMessagesUrl(id)`) and pass that; never hard-code a path. Only the path is type-checked this way, so type the request body with the schema the server validates (`SendMessageBody` from `@lightcode/ai`).

## Server (`apps/server`)
- Serve by default-exporting `{ port, fetch: app.fetch }`; don't call `Bun.serve()`.
- Return JSON with `c.json()`; handle errors globally in `app.onError()` in `src/app.ts`.
- Every error response is `{ success: false, message }`. For client errors, throw `HTTPException` from `hono/http-exception` with the status (also from validator hooks and middleware `onError`); `app.onError()` formats it. Anything else becomes a 500.
- Don't use the Hono CLI here: it runs the app under Node, which can't load the Prisma client or `Bun.*` calls. Check routes with `curl` against `bun run src/index.ts`.
- Flat layout: `src/index.ts` (serve), `src/app.ts` (compose), `src/routes/<group>.ts` (one file per route group, no subfolders).
- The agent (model, tools, stop rule, provider options, per-request instructions) is a `ToolLoopAgent` in `packages/ai/src/server/agent.ts`; change its settings there, not in the route. The model's id, display name and provider are in `packages/ai/src/model.ts`, which the CLI also reads. Routes only do HTTP and database work: they call `prepareMessages` and `streamReply`, and map `ChatRequestError` to a status.
- A route group file exports a chained `new Hono()` named `<group>Routes` (e.g. `sessionsRoutes` in `routes/sessions.ts`) with its Zod schemas at the top (schemas the CLI also needs live in `packages/ai/src/protocol.ts`); its paths are relative to its mount point.
- Mount each group in `src/app.ts` with `.route('/<group>', <group>Routes)` on the chained `app` (base path `/api`) so `AppType` carries its types to the CLI.
- Sessions API: `POST /api/sessions {prompt}` creates a session (the server picks the id, the prompt becomes the title), `GET /api/sessions/:id` returns it with its messages as JSON, and `POST /api/sessions/:id/messages` takes `{message, mode, environment}` (saves the new user message) or `{toolResults, mode, environment}` (results the CLI got from running the tools the last reply asked for; applied only to that reply's pending tool calls), loads the history and streams the reply in the same response. `environment` is prompt text only, never a path; `mode` picks the agent's tools. Unknown ids get a 404; clients never create session ids. Read and write sessions only through `src/session-store.ts`.
- Validate request input (query, JSON body) with `zValidator` from `@hono/zod-validator` and a Zod schema, then read it via `c.req.valid(...)`, not `c.req.json()`/`c.req.query()`. Invalid input gets a 400 before the handler runs, and the types reach the CLI through `AppType`.

## Commits
- Title: conventional commit, `type(scope): summary` (`feat`, `fix`, `chore`, `docs`, `refactor`, `test`), lowercase, no trailing period.
- Body: one bullet per change, each a single line of what changed. No paragraphs, no filler.
- Bullets are light but concrete: name the file, package, or behavior affected. Skip any bullet that just restates the title.
- Example:

  ```
  feat(cli): wire the CLI to the server with a typed Hono client

  - split Hono routes into apps/server/src/app.ts and export AppType
  - add @hono/client to the CLI and create lib/client.ts
  - ping /api/health on the About screen and display server status
  ```

## Planning
- Save plans in the `.plans/` folder of the app or package they're for (e.g. `apps/cli/.plans/NNNN-<topic>.md`, kebab-case, next number in that folder). Every `.plans/` folder is gitignored; never commit plans.
- Put lasting rules from a plan into this file.

## Testing
- Use `bun test`. So far only `packages/ai` has tests.
- CLI screens can be tested headlessly with `testRender` from `@opentui/react/test-utils`.

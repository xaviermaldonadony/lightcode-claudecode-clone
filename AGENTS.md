# Agent Guide

Bun monorepo: use Bun only, not npm, yarn, or pnpm. Scripts are in the root and per-app `package.json`.

## Validation (all apps)
- Parse untrusted or untyped data with a Zod schema instead of casting with `as`: route state, server responses, env vars, JSON, CLI args.
- Derive types from schemas with `z.infer<typeof schema>`; don't hand-write a matching type.
- Use `safeParse` where a fallback UI or default makes sense, `parse` where invalid data is a bug.
- Name schemas `<thing>Schema` (camelCase) and their types `<Thing>` (PascalCase).

## Packages (`packages/`)
- `packages/shared` (`@lightcode/shared`) holds only code shared by apps. Keep it minimal: small pure helpers and types, no deps, no build step.
- Export from `src/index.ts`; the package is consumed as TypeScript source.
- Add code there only when two or more apps need it. Keep single-app code in the app.
- Apps depend on it with `"@lightcode/shared": "workspace:*"`. Use `import type` for types.

## CLI (`apps/cli`)
- Built with OpenTUI (React). Invoke the `opentui` skill before any UI, layout, keyboard or TUI-testing work.
- Never call `process.exit()`; it leaves the terminal broken. Use `renderer.destroy()`.
- Structure `src/` by type: `screens/`, `components/`, `routes/`. `index.tsx` only creates the renderer and renders `RouterProvider`.
- Name files in kebab-case with matching PascalCase exports (`home-header.tsx` → `HomeHeader`).
- Name screens `<name>-screen.tsx` and prefix their components with the screen name (`chat-message.tsx`). Components used by several screens get no prefix (`prompt-input.tsx`).

### Routing (`react-router` v8, memory router)
- `src/routes/`: `router.tsx` (route table), `paths.ts` (path constants), `commands.ts` (slash commands → paths).
- Add a screen: a path in `paths.ts`, a route in `router.tsx`, optionally a command in `commands.ts`.
- Navigate with `navigate(paths.x)`, never raw strings. Pass data via `navigate(path, { state })`; the target screen exports a Zod schema (`chatStateSchema`) and its inferred type (`ChatState`), and reads state with `schema.safeParse(useLocation().state)`, never an `as` cast.
- Text inputs hold focus, so global keys use Esc or modifiers, not bare letters.

### Server calls
- Call the server only through the typed Hono RPC client (`hc<AppType>`) in `src/lib/client.ts`, never raw `fetch`. Add one helper there per endpoint.
- When a library makes the request itself (e.g. AI SDK `useChat` via `DefaultChatTransport`), export the endpoint URL from `client.ts` via RPC (`client.api.x.$url().toString()`, e.g. `chatUrl`) and pass that; never hard-code a path. Only the path is type-checked this way, so keep the library's request body in sync with the server's Zod schema.

## Server (`apps/server`)
- Serve by default-exporting `{ port, fetch: app.fetch }`; don't call `Bun.serve()`.
- Return JSON with `c.json()`; handle errors globally in `app.onError()` in `src/app.ts`.
- Flat layout: `src/index.ts` (serve), `src/app.ts` (compose), `src/routes/<group>.ts` (one file per route group, no subfolders).
- A route group file exports a chained `new Hono()` named `<group>Routes` (e.g. `chatRoutes` in `routes/chat.ts`) with its Zod schemas at the top; its paths are relative to its mount point.
- Mount each group in `src/app.ts` with `.route('/<group>', <group>Routes)` on the chained `app` (base path `/api`) so `AppType` carries its types to the CLI.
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
- No tests yet. Use `bun test` if adding them.
- CLI screens can be tested headlessly with `testRender` from `@opentui/react/test-utils`.

# Agent Guide

Bun monorepo: use Bun only, not npm, yarn, or pnpm. Scripts are in the root and per-app `package.json`.

## Packages (`packages/`)
- `packages/shared` (`@lightcode/shared`) holds only code shared by apps. Keep it minimal: small pure helpers and types, no deps, no build step.
- Export from `src/index.ts`; the package is consumed as TypeScript source.
- Add code there only when two or more apps need it. Keep single-app code in the app.
- Apps depend on it with `"@lightcode/shared": "workspace:*"`. Use `import type` for types.

## CLI (`apps/cli`)
- Never call `process.exit()`; it leaves the terminal broken. Use `renderer.destroy()`.

## Server (`apps/server`)
- Serve by default-exporting `{ port, fetch: app.fetch }`; don't call `Bun.serve()`.
- Return JSON with `c.json()`; handle errors globally in `app.onError()`.

## Testing
- No tests yet. Use `bun test` if adding them.

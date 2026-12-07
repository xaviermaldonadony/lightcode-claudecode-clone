// Typed, single source of truth for CLI environment config.
// Bun loads apps/cli/.env automatically at startup (see root `dev:cli` script,
// which runs with `--cwd apps/cli`), so this only reads; it doesn't load files.

export const SERVER_URL = process.env.SERVER_URL ?? 'http://localhost:3000';

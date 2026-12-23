// Caps that keep tool results small: they are sent to the server and paid for in tokens.
export const MAX_OUTPUT_CHARS = 50_000;
export const MAX_READ_LINES = 2_000;
export const MAX_LIST_ENTRIES = 500;
export const MAX_GLOB_RESULTS = 200;
export const MAX_GREP_MATCHES = 200;
export const MAX_GREP_FILE_BYTES = 1_000_000;
export const BASH_TIMEOUT_MS = 30_000;

export function truncate(text: string, max = MAX_OUTPUT_CHARS): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max)}\n... [truncated ${text.length - max} characters]`;
}

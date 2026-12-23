import { readdir } from 'node:fs/promises';
import { isIgnored } from './scan';
import { MAX_LIST_ENTRIES } from './limits';
import { defineExecutor } from './types';

export const listDir = defineExecutor('list_dir', {
  approval: 'auto',
  summary: ({ path }) => path ?? '.',
  async execute({ path = '.' }, { ws }) {
    const entries = await readdir(ws.resolve(path), { withFileTypes: true }).catch(() => {
      throw new Error(`Not a directory: ${path}`);
    });
    const names = entries
      .filter((entry) => !isIgnored(entry.name))
      .map((entry) => (entry.isDirectory() ? `${entry.name}/` : entry.name))
      .sort();
    const shown = names.slice(0, MAX_LIST_ENTRIES);
    if (names.length > shown.length) shown.push(`... [${names.length - shown.length} more entries]`);
    return shown.length ? shown.join('\n') : '(empty directory)';
  },
});

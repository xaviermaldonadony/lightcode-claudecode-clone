import { stat } from 'node:fs/promises';
import { MAX_GLOB_RESULTS } from '../lib/limits';
import { scanFiles } from '../lib/scan';
import { defineExecutor } from '../define-executor';
import { glob as definition } from './definition';

export const glob = defineExecutor(definition, {
  summary: ({ pattern }) => pattern,
  async execute({ pattern, path = '.' }, { ws }) {
    const files = await scanFiles(ws, ws.resolve(path), pattern);
    const withTimes = await Promise.all(files.map(async (file) => ({ file, mtime: (await stat(file)).mtimeMs })));
    withTimes.sort((a, b) => b.mtime - a.mtime);
    const shown = withTimes.slice(0, MAX_GLOB_RESULTS).map(({ file }) => ws.display(file));
    if (withTimes.length > shown.length) shown.push(`... [${withTimes.length - shown.length} more files]`);
    return shown.length ? shown.join('\n') : 'No files matched.';
  },
});

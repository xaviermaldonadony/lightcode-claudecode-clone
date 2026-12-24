import { stat } from 'node:fs/promises';
import { MAX_READ_LINES, truncate } from '../lib/limits';
import { looksBinary } from '../lib/looks-binary';
import { defineExecutor } from '../define-executor';
import { readFile as definition } from './definition';

export const readFile = defineExecutor(definition, {
  summary: ({ path }) => path,
  async execute({ path, offset = 1, limit = MAX_READ_LINES }, { ws }) {
    const absolute = ws.resolve(path);
    const info = await stat(absolute).catch(() => null);
    if (!info) throw new Error(`File not found: ${path}`);
    if (!info.isFile()) throw new Error(`Not a file: ${path}`);
    const file = Bun.file(absolute);
    if (await looksBinary(file)) throw new Error(`Binary file, not shown: ${path}`);

    const lines = (await file.text()).split('\n');
    const start = offset - 1;
    const slice = lines.slice(start, start + Math.min(limit, MAX_READ_LINES));
    if (slice.length === 0) return `(no lines at offset ${offset}; the file has ${lines.length} lines)`;
    const body = slice.map((line, i) => `${start + i + 1}\t${line}`).join('\n');
    const more = start + slice.length < lines.length ? `\n... [${lines.length - start - slice.length} more lines; use offset ${start + slice.length + 1}]` : '';
    return truncate(body) + more;
  },
});

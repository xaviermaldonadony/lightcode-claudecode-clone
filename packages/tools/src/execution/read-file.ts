import { stat } from 'node:fs/promises';
import { MAX_READ_LINES, truncate } from './limits';
import { defineExecutor } from './types';

export async function looksBinary(file: Blob): Promise<boolean> {
  const head = new Uint8Array(await file.slice(0, 8000).arrayBuffer());
  return head.includes(0);
}

export const readFile = defineExecutor('read_file', {
  approval: 'auto',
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

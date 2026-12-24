import { mkdir, stat } from 'node:fs/promises';
import { dirname } from 'node:path';
import { defineExecutor } from '../define-executor';
import { writeFile as definition } from './definition';

export const writeFile = defineExecutor(definition, {
  summary: ({ path }) => path,
  async execute({ path, content }, { ws }) {
    const absolute = ws.resolve(path);
    if ((await stat(absolute).catch(() => null))?.isDirectory()) throw new Error(`Is a directory: ${path}`);
    await mkdir(dirname(absolute), { recursive: true });
    const bytes = await Bun.write(absolute, content);
    return `Wrote ${bytes} bytes to ${ws.display(absolute)}.`;
  },
});

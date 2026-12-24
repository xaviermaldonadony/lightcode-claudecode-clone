import { MAX_GREP_FILE_BYTES, MAX_GREP_MATCHES, truncate } from '../lib/limits';
import { looksBinary } from '../lib/looks-binary';
import { scanFiles } from '../lib/scan';
import { defineExecutor } from '../define-executor';
import { grep as definition } from './definition';

export const grep = defineExecutor(definition, {
  summary: ({ pattern }) => pattern,
  async execute({ pattern, path = '.', glob = '**/*' }, { ws, signal }) {
    let regex: RegExp;
    try {
      regex = new RegExp(pattern);
    } catch (error) {
      throw new Error(`Invalid regular expression: ${error instanceof Error ? error.message : String(error)}`);
    }

    const matches: string[] = [];
    let total = 0;
    for (const absolute of await scanFiles(ws, ws.resolve(path), glob)) {
      signal.throwIfAborted();
      const file = Bun.file(absolute);
      if (file.size > MAX_GREP_FILE_BYTES || (await looksBinary(file))) continue;
      const lines = (await file.text()).split('\n');
      for (const [index, line] of lines.entries()) {
        if (!regex.test(line)) continue;
        total += 1;
        if (matches.length < MAX_GREP_MATCHES) matches.push(`${ws.display(absolute)}:${index + 1}:${line.slice(0, 300)}`);
      }
    }
    if (total === 0) return 'No matches.';
    const more = total > matches.length ? `\n... [${total - matches.length} more matches]` : '';
    return truncate(matches.join('\n')) + more;
  },
});

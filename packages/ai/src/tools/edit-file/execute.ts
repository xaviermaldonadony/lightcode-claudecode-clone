import { defineExecutor } from '../define-executor';
import { editFile as definition } from './definition';

export const editFile = defineExecutor(definition, {
  summary: ({ path }) => path,
  async execute({ path, old_string, new_string, replace_all = false }, { ws }) {
    if (old_string === new_string) throw new Error('old_string and new_string are identical.');
    const absolute = ws.resolve(path);
    const file = Bun.file(absolute);
    if (!(await file.exists())) throw new Error(`File not found: ${path}`);

    const text = await file.text();
    const count = text.split(old_string).length - 1;
    if (count === 0) throw new Error('old_string was not found. Read the file again and match it exactly, including whitespace.');
    if (count > 1 && !replace_all) {
      throw new Error(`old_string matches ${count} places. Add surrounding context to make it unique, or set replace_all.`);
    }
    // split/join replaces literally; String.replace would interpret "$&" in new_string.
    await Bun.write(absolute, text.split(old_string).join(new_string));
    return `Edited ${ws.display(absolute)}: replaced ${replace_all ? count : 1} occurrence(s).`;
  },
});

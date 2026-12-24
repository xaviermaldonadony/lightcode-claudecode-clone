import type { z } from 'zod';
import { bash } from './bash/definition';
import { editFile } from './edit-file/definition';
import { glob } from './glob/definition';
import { grep } from './grep/definition';
import { listDir } from './list-dir/definition';
import { readFile } from './read-file/definition';
import { writeFile } from './write-file/definition';

// The contract for the agent's tools, and the one place that lists them. The key is the tool's name.
// The server declares them to the model (no execute); the CLI runs them on the user's machine.
//
// To add a tool, e.g. delete_files:
//   1. delete-files/definition.ts: its name, description, approval and input schema.
//   2. A line below. executors.ts now has a type error until step 4.
//   3. delete-files/execute.ts: the code that runs it.
//   4. A line in executors.ts.
// Then run `bun run typecheck` and `bun test`. The apps need no changes.
export const toolDefinitions = {
  read_file: readFile,
  list_dir: listDir,
  glob,
  grep,
  write_file: writeFile,
  edit_file: editFile,
  bash,
} as const;

export type ToolName = keyof typeof toolDefinitions;
export type ToolInput<N extends ToolName> = z.infer<(typeof toolDefinitions)[N]['inputSchema']>;

export function isToolName(name: string): name is ToolName {
  return Object.hasOwn(toolDefinitions, name);
}

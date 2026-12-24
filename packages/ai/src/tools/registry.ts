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
// To add a tool: a <name>/ folder with definition.ts and execute.ts, a line below, and a line in
// executors.ts (which fails to type-check until it exists).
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

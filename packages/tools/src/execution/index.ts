import { isToolName, type ToolName } from '../definitions';
import { bash } from './bash';
import { editFile } from './edit-file';
import { glob } from './glob';
import { grep } from './grep';
import { listDir } from './list-dir';
import { readFile } from './read-file';
import type { Executor } from './types';
import { writeFile } from './write-file';

export type { Executor, ToolContext } from './types';
export { createWorkspace, type Workspace } from './workspace';

// The one place to register a tool. `satisfies` makes this fail to type-check
// when a tool defined in ../definitions has no executor here.
const executors = {
  read_file: readFile,
  list_dir: listDir,
  glob,
  grep,
  write_file: writeFile,
  edit_file: editFile,
  bash,
} satisfies Record<ToolName, Executor>;

// The executor for a tool name from the model, or undefined for a name we don't have.
export function getExecutor(name: string): Executor | undefined {
  return isToolName(name) ? executors[name] : undefined;
}

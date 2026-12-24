import { isToolName, type ToolName } from './registry';
import { bash } from './bash/execute';
import { editFile } from './edit-file/execute';
import { glob } from './glob/execute';
import { grep } from './grep/execute';
import { listDir } from './list-dir/execute';
import { readFile } from './read-file/execute';
import type { Executor } from './define-executor';
import { writeFile } from './write-file/execute';

// The code that runs each tool on the user's machine. CLI only: the hosted server must never import this.
// `satisfies` makes this fail to type-check when a tool in ./registry has no executor here.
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

// What a tool call works on, in one line (a path, or the command). Empty for an unknown tool or incomplete input.
export function summarizeToolCall(name: string, input: unknown): string {
  return getExecutor(name)?.summarize(input) ?? '';
}

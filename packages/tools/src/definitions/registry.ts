import type { z } from "zod"
import { bash } from "./bash"
import { editFile } from "./edit-file"
import { glob } from "./glob"
import { grep } from "./grep"
import { listDir } from "./list-dir"
import { readFile } from "./read-file"
import { writeFile } from "./write-file"

// The contract for the agent's tools, and the one place that lists them. The key is the tool's name.
// The server declares them to the model (no execute); the CLI runs them on the user's machine.
// To add a tool: a file here, a line below, then an executor in ../execution/ and a line in
// apps/server/src/tools.ts (each fails to type-check until it exists).
export const toolDefinitions = {
  read_file: readFile,
  list_dir: listDir,
  glob,
  grep,
  write_file: writeFile,
  edit_file: editFile,
  bash,
} as const

export type ToolName = keyof typeof toolDefinitions
export type ToolInput<N extends ToolName> = z.infer<(typeof toolDefinitions)[N]["inputSchema"]>

export function isToolName(name: string): name is ToolName {
  return Object.hasOwn(toolDefinitions, name)
}

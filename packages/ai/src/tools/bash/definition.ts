import { z } from "zod"
import { defineTool } from "../define-tool"

export const bash = defineTool({
  description:
    "Run a shell command in the workspace root and return its exit code, stdout and stderr. The user must approve every command. Commands time out after 30 seconds.",
  inputSchema: z.object({
    command: z.string().min(1).describe("The command to run with bash -c."),
    description: z.string().optional().describe("A short sentence on what the command does."),
  }),
})

import { toolDefinitions, type ToolName } from '@lightcode/tools';
import { tool } from 'ai';

// Declarations only: there is no `execute`, so the AI SDK hands each call to the client.
// The server is hosted away from the user's files; the CLI runs them (@lightcode/tools/execute).
// Add new tools to toolDefinitions in @lightcode/tools, then list them here.
export const tools = {
  read_file: tool(toolDefinitions.read_file),
  list_dir: tool(toolDefinitions.list_dir),
  glob: tool(toolDefinitions.glob),
  grep: tool(toolDefinitions.grep),
  write_file: tool(toolDefinitions.write_file),
  edit_file: tool(toolDefinitions.edit_file),
  bash: tool(toolDefinitions.bash),
} satisfies Record<ToolName, unknown>;

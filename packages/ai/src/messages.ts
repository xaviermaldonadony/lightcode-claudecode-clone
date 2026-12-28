import type { UIMessage } from 'ai';
import type { Mode } from './modes';
import type { ToolResultOutput } from './protocol';
import type { ToolInput, ToolName } from './tools/registry';

// A chat message with this agent's tool names and inputs. Outputs are only known to be JSON:
// the tools are declared without execute, so there is no result type to infer.
export type CodingMessage = UIMessage<
  unknown,
  { mode: { mode: Mode } },
  { [Name in ToolName]: { input: ToolInput<Name>; output: ToolResultOutput } }
>;

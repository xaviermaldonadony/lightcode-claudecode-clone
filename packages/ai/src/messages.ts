import type { UIMessage } from 'ai';
import type { ToolResultOutput } from './protocol';
import type { ToolInput, ToolName } from './tools/registry';

// A chat message with this agent's tool names and inputs. Outputs are only known to be JSON:
// the tools are declared without execute, so there is no result type to infer.
export type CodingMessage = UIMessage<
  unknown,
  never,
  { [Name in ToolName]: { input: ToolInput<Name>; output: ToolResultOutput } }
>;

import { anthropic } from '@ai-sdk/anthropic';
import { isStepCount, ToolLoopAgent, type InferUITools, type UIMessage } from 'ai';
import { buildInstructions, environmentSchema } from './system-prompt';
import { tools } from './tools';

export const modelId = 'claude-haiku-5-5';

// The model, tools and loop settings. The instructions are built per request from the CLI's environment.
export const codingAgent = new ToolLoopAgent({
  model: anthropic(modelId),
  // No execute: tool calls stream to the CLI, which runs them and sends the results back.
  tools,
  // A step is one model call; the tool loop continues in a new request after the CLI answers,
  // so this only bounds the steps the server can take in one request.
  stopWhen: isStepCount(25),
  // Reasoning text is empty unless display is 'summarized'.
  providerOptions: {
    anthropic: {
      thinking: { type: 'adaptive', display: 'summarized' },
    },
  },
  callOptionsSchema: environmentSchema,
  prepareCall: ({ options, ...settings }) => ({
    ...settings,
    instructions: buildInstructions(options),
  }),
});

type AgentTools = InferUITools<typeof codingAgent.tools>;

// The chat message with this agent's tool names and inputs. The CLI imports it as a type only.
// Outputs are unknown: the tools have no execute here, so there is nothing to infer them from.
export type CodingMessage = UIMessage<
  unknown,
  never,
  { [Name in keyof AgentTools]: { input: AgentTools[Name]['input']; output: unknown } }
>;

import { anthropic } from '@ai-sdk/anthropic';
import { isStepCount, ToolLoopAgent } from 'ai';
import { environmentSchema } from '../protocol';
import { toolDefinitions } from '../tools/registry';
import { buildInstructions } from './system-prompt';

export const modelId = 'claude-haiku-5-5';

// The model, tools and loop settings. The instructions are built per request from the CLI's environment.
export const codingAgent = new ToolLoopAgent({
  model: anthropic(modelId),
  // No execute: tool calls stream to the CLI, which runs them and sends the results back.
  tools: toolDefinitions,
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

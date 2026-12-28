import { anthropic } from '@ai-sdk/anthropic';
import { isStepCount, ToolLoopAgent, type LanguageModel } from 'ai';
import { z } from 'zod';
import { model } from '../model';
import { modes } from '../modes';
import { environmentSchema, modeSchema } from '../protocol';
import { toolDefinitions } from '../tools/registry';
import { buildInstructions } from './system-prompt';

// What each request sets.
const callOptionsSchema = z.object({ mode: modeSchema, environment: environmentSchema });

// The tools and loop settings. The mode picks the active tools, and the instructions are built per request.
export function createCodingAgent(languageModel: LanguageModel) {
  return new ToolLoopAgent({
    model: languageModel,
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
    callOptionsSchema,
    prepareCall: ({ options, ...settings }) => ({
      ...settings,
      // A call to any other tool comes back to the model as an "unavailable tool" error.
      activeTools: modes[options.mode].tools,
      instructions: buildInstructions(options),
    }),
  });
}

export const codingAgent = createCodingAgent(anthropic(model.id));

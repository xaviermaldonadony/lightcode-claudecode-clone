import { Hono } from 'hono';
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  isStepCount,
  streamText,
  tool,
  toUIMessageStream,
  validateUIMessages,
} from 'ai';
import { anthropic } from '@ai-sdk/anthropic';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';

// Shape check only; validateUIMessages does the strict per-message validation.
const chatSchema = z.object({
  messages: z.array(z.unknown()).min(1, 'messages is required'),
});

// Demo tools: they exist only so the CLI can show every tool state. Replace them with real tools.
// The delays keep the short-lived states ("running...", "approved") on screen long enough to see.
const demoTools = {
  // Auto-approved (see toolApproval), then succeeds.
  getTime: tool({
    description: 'Get the current server time.',
    inputSchema: z.object({}),
    execute: async () => {
      await Bun.sleep(2000);
      return new Date().toISOString();
    },
  }),
  // Always fails.
  readFile: tool({
    description: 'Read a file from disk.',
    inputSchema: z.object({ path: z.string() }),
    // Explicit return type: a body that only throws infers `never`, which breaks tool()'s typing.
    execute: async ({ path }): Promise<string> => {
      await Bun.sleep(1000);
      throw new Error(`Permission denied: ${path}`);
    },
  }),
  // Auto-denied (see toolApproval), so execute never runs.
  deleteFile: tool({
    description: 'Delete a file from disk.',
    inputSchema: z.object({ path: z.string() }),
    execute: async () => 'deleted',
  }),
};

// Mounted at /api/chat in app.ts; paths here are relative to that prefix.
export const chatRoutes = new Hono()
  // Stateless chat: the client sends the full history each turn.
  .post('/', zValidator('json', chatSchema), async (c) => {
    const messages = await validateUIMessages({ messages: c.req.valid('json').messages });
    const result = streamText({
      model: anthropic('claude-haiku-5-5'),
      instructions: 'You are LightCode, a helpful coding assistant.',
      messages: await convertToModelMessages(messages),
      tools: demoTools,
      toolApproval: { getTime: 'approved', deleteFile: 'denied' },
      // Let the model reply after the tool results instead of stopping at the first call.
      stopWhen: isStepCount(5),
      // Reasoning text is empty unless display is 'summarized'.
      providerOptions: { anthropic: { thinking: { type: 'adaptive', display: 'summarized' } } },
    });
    return createUIMessageStreamResponse({
      // Send the real error text instead of the SDK's generic "An error occurred.".
      stream: toUIMessageStream({
        stream: result.stream,
        onError: (error) => (error instanceof Error ? error.message : String(error)),
      }),
    });
  });

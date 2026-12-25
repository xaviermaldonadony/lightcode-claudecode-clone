import { z } from 'zod';
import { modeNames } from './modes';

// The body of POST /api/sessions/:id/messages: the server validates it, the CLI's transport is typed by it.

// Where the user's CLI is running. This is prompt text only: the server never uses it as a path,
// and the CLI's workspace guardrail is what keeps the agent inside the directory.
export const environmentSchema = z.object({
  cwd: z.string().min(1).max(500),
  platform: z.string().min(1).max(50),
  shell: z.string().max(100).optional(),
  date: z.string().max(50).optional(),
});
export type Environment = z.infer<typeof environmentSchema>;

// What the agent may do in this turn (see modes.ts).
export const modeSchema = z.enum(modeNames);

// The client sends either a new user message, or (after the CLI ran the tools the model asked for)
// the results of those tool calls. The server loads the rest of the session itself.
// Shape check only; validateUIMessages does the strict per-message validation.
// role must be 'user' so a client can't insert assistant replies into the history.
export const newMessageSchema = z.object({
  message: z.looseObject({
    id: z.string().min(1).max(100),
    role: z.literal('user'),
    parts: z.array(z.unknown()).min(1),
  }),
  mode: modeSchema,
  environment: environmentSchema,
});

// What a tool may return: it travels to the server as JSON.
const toolOutputSchema = z.json();
export type ToolResultOutput = z.infer<typeof toolOutputSchema>;

// Applied only to tool calls still waiting in the last stored assistant message (see applyToolResults in server/history.ts).
export const toolResultSchema = z.union([
  z.object({ toolCallId: z.string().min(1).max(200), output: toolOutputSchema }),
  z.object({
    toolCallId: z.string().min(1).max(200),
    errorText: z.string().max(10_000),
  }),
]);
export type ToolResult = z.infer<typeof toolResultSchema>;

export const toolResultsSchema = z.object({
  toolResults: z.array(toolResultSchema).min(1).max(50),
  mode: modeSchema,
  environment: environmentSchema,
});

export const sendMessageSchema = z.union([newMessageSchema, toolResultsSchema]);
export type SendMessageBody = z.infer<typeof sendMessageSchema>;

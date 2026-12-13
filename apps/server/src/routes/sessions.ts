import { Hono } from 'hono';
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  generateId,
  isStepCount,
  isToolUIPart,
  safeValidateUIMessages,
  type LanguageModelUsage,
  type UIMessage,
  streamText,
  tool,
  toUIMessageStream,
  validateUIMessages,
} from 'ai';
import { anthropic } from '@ai-sdk/anthropic';
import { zValidator } from '@hono/zod-validator';
import { bodyLimit } from 'hono/body-limit';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import { createSession, failRun, finishRun, getSession, loadHistory, sessionExists, startRun } from '../session-store';

// The prompt that starts a session; it becomes the title. The client sends it as the first message next.
const createSessionSchema = z.object({ prompt: z.string().trim().min(1).max(10_000) });

const sessionParamSchema = z.object({ id: z.string().min(1).max(100) });

// The client sends only the new message; the server loads the rest of the session.
// Shape check only; validateUIMessages does the strict per-message validation.
// role must be 'user' so a client can't insert assistant replies into the history.
const sendMessageSchema = z.object({
  message: z.looseObject({
    id: z.string().min(1).max(100),
    role: z.literal('user'),
    parts: z.array(z.unknown()).min(1),
  }),
});

const modelId = 'claude-haiku-5-5';

// "message.parts.0.text: Invalid input: ..." for the first problem Zod found.
function issueText(issues: z.core.$ZodIssue[]): string {
  const issue = issues[0];
  if (!issue) return 'Invalid request body.';
  return `${issue.path.join('.') || 'body'}: ${issue.message}`;
}

// zValidator hook for every target (json, param): invalid input is a 400 in the app's error shape.
function validationHook(result: { success: true } | { success: false; error: z.core.$ZodError }) {
  if (!result.success) {
    throw new HTTPException(400, { message: issueText(result.error.issues) });
  }
}

function sessionNotFound(): never {
  throw new HTTPException(404, { message: 'Session not found.' });
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

const finishedToolStates = new Set(['output-available', 'output-error', 'output-denied']);

// A cancelled reply can stop mid-tool (e.g. approved but not yet run). The database keeps that
// call, but Claude rejects a call without a result, so leave unfinished ones out of the prompt.
function withoutUnfinishedToolCalls(messages: UIMessage[]): UIMessage[] {
  return messages.map((message) => ({
    ...message,
    parts: message.parts.filter((part) => !isToolUIPart(part) || finishedToolStates.has(part.state)),
  }));
}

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

// Mounted at /api/sessions in app.ts; paths here are relative to that prefix.
export const sessionsRoutes = new Hono()
  .post('/', zValidator('json', createSessionSchema, validationHook), async (c) => {
    const session = await createSession(c.req.valid('json').prompt);
    return c.json(session, 201);
  })
  .get('/:id', zValidator('param', sessionParamSchema, validationHook), async (c) => {
    const session = await getSession(c.req.valid('param').id);
    if (!session) sessionNotFound();
    return c.json(session, 200);
  })
  // Saves the user message and streams the reply in the same response (Esc in the CLI closes it to stop).
  .post(
    '/:id/messages',
    // Every message is saved, so cap what a client can send.
    bodyLimit({
      maxSize: 1024 * 1024,
      onError: () => {
        throw new HTTPException(413, { message: 'Request body is larger than 1 MB.' });
      },
    }),
    zValidator('param', sessionParamSchema, validationHook),
    zValidator('json', sendMessageSchema, validationHook),
    async (c) => {
      const { id: sessionId } = c.req.valid('param');
      const { message } = c.req.valid('json');
      if (!(await sessionExists(sessionId))) sessionNotFound();
      // A bad new message is the client's mistake (400); check it alone before saving anything.
      const checked = await safeValidateUIMessages({ messages: [message], tools: demoTools });
      if (!checked.success) {
        // The SDK wraps a ZodError whose paths start at the array index; swap that for "message".
        const { cause } = checked.error;
        const issues = cause instanceof z.ZodError ? cause.issues.map((i) => ({ ...i, path: ['message', ...i.path.slice(1)] })) : [];
        throw new HTTPException(400, { message: issues.length ? issueText(issues) : 'Invalid message.' });
      }
      // Stored history that no longer validates is a server problem, so this one stays a 500.
      const messages = await validateUIMessages({
        messages: [...(await loadHistory(sessionId)), message],
        tools: demoTools,
      });
      const userMessage = messages[messages.length - 1]!;
      const runId = await startRun({ sessionId, model: modelId, message: userMessage });

      try {
        // Set by streamText's onEnd, which runs before the UI stream's onEnd. Stays unset on failure or cancel.
        let usage: LanguageModelUsage | undefined;
        const result = streamText({
          model: anthropic(modelId),
          instructions: 'You are LightCode, a helpful coding assistant.',
          messages: await convertToModelMessages(withoutUnfinishedToolCalls(messages)),
          tools: demoTools,
          toolApproval: { getTime: 'approved', deleteFile: 'denied' },
          // Let the model reply after the tool results instead of stopping at the first call.
          stopWhen: isStepCount(5),
          // Reasoning text is empty unless display is 'summarized'.
          providerOptions: { anthropic: { thinking: { type: 'adaptive', display: 'summarized' } } },
          // Stop the model and tools when the client disconnects (e.g. Esc in the CLI).
          abortSignal: c.req.raw.signal,
          onEnd: (event) => {
            usage = event.totalUsage;
          },
        });
        return createUIMessageStreamResponse({
          stream: toUIMessageStream({
            stream: result.stream,
            // Send the real error text instead of the SDK's generic "An error occurred.".
            onError: errorText,
            originalMessages: messages,
            // Server-side id, so the saved reply and the one the CLI shows match.
            generateMessageId: generateId,
            onEnd: async ({ responseMessage, outcome, isAborted, isCancelled, finishReason }) => {
              if (outcome.status === 'completed') {
                await finishRun({ runId, status: 'completed', finishReason, usage, message: responseMessage });
              } else if (isAborted || isCancelled) {
                await finishRun({ runId, status: 'cancelled', finishReason, message: responseMessage });
              } else {
                const error = outcome.status === 'failed' ? errorText(outcome.error) : 'Reply ended unexpectedly.';
                await finishRun({ runId, status: 'failed', error, finishReason, message: responseMessage });
              }
            },
          }),
        });
      } catch (error) {
        await failRun(runId, errorText(error));
        throw error;
      }
    },
  );

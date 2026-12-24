import { Hono } from 'hono';
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  generateId,
  safeValidateUIMessages,
  type LanguageModelUsage,
  type UIMessage,
  toUIMessageStream,
  validateUIMessages,
} from 'ai';
import { zValidator } from '@hono/zod-validator';
import { bodyLimit } from 'hono/body-limit';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import { sendMessageSchema, toolDefinitions } from '@lightcode/ai';
import {
  applyToolResults,
  codingAgent,
  modelId,
  ToolResultsError,
  withoutUnfinishedToolCalls,
} from '@lightcode/ai/server';
import {
  createSession,
  failRun,
  finishRun,
  getSession,
  loadHistory,
  sessionExists,
  startRun,
} from '../session-store';

// The prompt that starts a session; it becomes the title. The client sends it as the first message next.
const createSessionSchema = z.object({
  prompt: z.string().trim().min(1).max(10_000),
});

const sessionParamSchema = z.object({ id: z.string().min(1).max(100) });

// "message.parts.0.text: Invalid input: ..." for the first problem Zod found.
function issueText(issues: z.core.$ZodIssue[]): string {
  const issue = issues[0];
  if (!issue) return 'Invalid request body.';
  return `${issue.path.join('.') || 'body'}: ${issue.message}`;
}

// zValidator hook for every target (json, param): invalid input is a 400 in the app's error shape.
function validationHook(
  result: { success: true } | { success: false; error: z.core.$ZodError },
) {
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

// applyToolResults, with its errors as HTTP ones.
function patchHistory(...args: Parameters<typeof applyToolResults>) {
  try {
    return applyToolResults(...args);
  } catch (error) {
    if (!(error instanceof ToolResultsError)) throw error;
    throw new HTTPException(error.reason === 'not-waiting' ? 409 : 400, { message: error.message });
  }
}

// Mounted at /api/sessions in app.ts; paths here are relative to that prefix.
export const sessionsRoutes = new Hono()
  .post(
    '/',
    zValidator('json', createSessionSchema, validationHook),
    async (c) => {
      const session = await createSession(c.req.valid('json').prompt);
      return c.json(session, 201);
    },
  )
  .get(
    '/:id',
    zValidator('param', sessionParamSchema, validationHook),
    async (c) => {
      const session = await getSession(c.req.valid('param').id);
      if (!session) sessionNotFound();
      return c.json(session, 200);
    },
  )
  // Saves the user message and streams the reply in the same response (Esc in the CLI closes it to stop).
  .post(
    '/:id/messages',
    // Every message is saved, so cap what a client can send.
    bodyLimit({
      maxSize: 1024 * 1024,
      onError: () => {
        throw new HTTPException(413, {
          message: 'Request body is larger than 1 MB.',
        });
      },
    }),
    zValidator('param', sessionParamSchema, validationHook),
    zValidator('json', sendMessageSchema, validationHook),
    async (c) => {
      const { id: sessionId } = c.req.valid('param');
      const body = c.req.valid('json');
      if (!(await sessionExists(sessionId))) sessionNotFound();

      // Stored history that no longer validates is a server problem, so these stay 500s.
      let messages: UIMessage[];
      let newMessage: UIMessage | undefined;
      if ('message' in body) {
        // A bad new message is the client's mistake (400); check it alone before saving anything.
        const checked = await safeValidateUIMessages({
          messages: [body.message],
          tools: toolDefinitions,
        });
        if (!checked.success) {
          // The SDK wraps a ZodError whose paths start at the array index; swap that for "message".
          const { cause } = checked.error;
          const issues =
            cause instanceof z.ZodError
              ? cause.issues.map((i) => ({
                  ...i,
                  path: ['message', ...i.path.slice(1)],
                }))
              : [];
          throw new HTTPException(400, {
            message: issues.length ? issueText(issues) : 'Invalid message.',
          });
        }
        messages = await validateUIMessages({
          messages: [...(await loadHistory(sessionId)), body.message],
          tools: toolDefinitions,
        });
        newMessage = messages[messages.length - 1];
      } else {
        // The CLI ran the tools the last reply asked for: fill in their results and continue that reply.
        const stored = await loadHistory(sessionId);
        // validateUIMessages rejects an empty list, and there is nothing to continue in a new session.
        if (stored.length === 0)
          throw new HTTPException(409, {
            message: 'No tool calls are waiting for results.',
          });
        const history = await validateUIMessages({ messages: stored, tools: toolDefinitions });
        const patched = patchHistory(history, body.toolResults);
        const checked = await safeValidateUIMessages({
          messages: patched,
          tools: toolDefinitions,
        });
        if (!checked.success)
          throw new HTTPException(400, { message: 'Invalid tool results.' });
        messages = checked.data;
      }
      const runId = await startRun({
        sessionId,
        model: modelId,
        message: newMessage,
      });

      try {
        // Set by the agent's onEnd, which runs before the UI stream's onEnd. Stays unset on failure or cancel.
        let usage: LanguageModelUsage | undefined;
        const result = await codingAgent.stream({
          messages: await convertToModelMessages(
            withoutUnfinishedToolCalls(messages),
          ),
          options: body.environment,
          // Stop the model when the client disconnects (e.g. Esc in the CLI).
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
            onEnd: async ({
              responseMessage,
              outcome,
              isAborted,
              isCancelled,
              finishReason,
            }) => {
              if (outcome.status === 'completed') {
                await finishRun({
                  runId,
                  status: 'completed',
                  finishReason,
                  usage,
                  message: responseMessage,
                });
              } else if (isAborted || isCancelled) {
                await finishRun({
                  runId,
                  status: 'cancelled',
                  finishReason,
                  message: responseMessage,
                });
              } else {
                const error =
                  outcome.status === 'failed'
                    ? errorText(outcome.error)
                    : 'Reply ended unexpectedly.';
                await finishRun({
                  runId,
                  status: 'failed',
                  error,
                  finishReason,
                  message: responseMessage,
                });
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

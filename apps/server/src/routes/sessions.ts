import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { bodyLimit } from 'hono/body-limit';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import { sendMessageSchema } from '@lightcode/ai';
import { ChatRequestError, modelId, prepareMessages, streamReply } from '@lightcode/ai/server';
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

// prepareMessages' errors as HTTP ones; anything else stays a 500.
function toHttpError(error: unknown): unknown {
  if (!(error instanceof ChatRequestError)) return error;
  return new HTTPException(error.reason === 'not-waiting' ? 409 : 400, {
    message: error.issues.length ? issueText(error.issues) : error.message,
  });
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

      const { messages, newMessage } = await prepareMessages(await loadHistory(sessionId), body).catch((error: unknown) => {
        throw toHttpError(error);
      });
      const runId = await startRun({ sessionId, model: modelId, message: newMessage });
      try {
        return await streamReply({
          messages,
          mode: body.mode,
          environment: body.environment,
          // Aborts when the client disconnects (e.g. Esc in the CLI).
          abortSignal: c.req.raw.signal,
          onFinish: (end) => finishRun({ runId, ...end }),
        });
      } catch (error) {
        await failRun(runId, errorText(error));
        throw error;
      }
    },
  );

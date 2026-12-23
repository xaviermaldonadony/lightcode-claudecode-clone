import { Hono } from 'hono';
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  generateId,
  isToolUIPart,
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
import { codingAgent, modelId } from '../agent';
import {
  createSession,
  failRun,
  finishRun,
  getSession,
  loadHistory,
  sessionExists,
  startRun,
} from '../session-store';
import { environmentSchema } from '../system-prompt';
import { tools } from '../tools';

// The prompt that starts a session; it becomes the title. The client sends it as the first message next.
const createSessionSchema = z.object({
  prompt: z.string().trim().min(1).max(10_000),
});

const sessionParamSchema = z.object({ id: z.string().min(1).max(100) });

// The client sends either a new user message, or (after the CLI ran the tools the model asked for)
// the results of those tool calls. The server loads the rest of the session itself.
// Shape check only; validateUIMessages does the strict per-message validation.
// role must be 'user' so a client can't insert assistant replies into the history.
const newMessageSchema = z.object({
  message: z.looseObject({
    id: z.string().min(1).max(100),
    role: z.literal('user'),
    parts: z.array(z.unknown()).min(1),
  }),
  environment: environmentSchema,
});

// Applied only to tool calls still waiting in the last stored assistant message (see applyToolResults).
const toolResultSchema = z.union([
  z.object({ toolCallId: z.string().min(1).max(200), output: z.json() }),
  z.object({
    toolCallId: z.string().min(1).max(200),
    errorText: z.string().max(10_000),
  }),
]);
type ToolResult = z.infer<typeof toolResultSchema>;

const toolResultsSchema = z.object({
  toolResults: z.array(toolResultSchema).min(1).max(50),
  environment: environmentSchema,
});

const sendMessageSchema = z.union([newMessageSchema, toolResultsSchema]);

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

const finishedToolStates = new Set([
  'output-available',
  'output-error',
  'output-denied',
]);

// A cancelled reply can stop mid-tool (e.g. the user quit before approving). The database keeps that
// call, but Claude rejects a call without a result, so leave unfinished ones out of the prompt,
// along with any message that has nothing left in it.
function withoutUnfinishedToolCalls(messages: UIMessage[]): UIMessage[] {
  return messages
    .map((message) => ({
      ...message,
      parts: message.parts.filter(
        (part) => !isToolUIPart(part) || finishedToolStates.has(part.state),
      ),
    }))
    .filter((message) =>
      message.parts.some((part) => part.type !== 'step-start'),
    );
}

// Fills in the results the CLI sent for the tool calls the last assistant message is waiting on.
// Anything else in the history stays as stored, so a client can't rewrite it.
function applyToolResults(
  history: UIMessage[],
  results: ToolResult[],
): unknown[] {
  const last = history.at(-1);
  const pending = new Set(
    last?.role === 'assistant'
      ? last.parts
          .filter(
            (part) => isToolUIPart(part) && part.state === 'input-available',
          )
          .map((part) => (isToolUIPart(part) ? part.toolCallId : ''))
      : [],
  );
  if (!last || pending.size === 0) {
    throw new HTTPException(409, {
      message: 'No tool calls are waiting for results.',
    });
  }
  const byId = new Map(results.map((result) => [result.toolCallId, result]));
  const unknownId = results.find((result) => !pending.has(result.toolCallId));
  if (unknownId)
    throw new HTTPException(400, {
      message: `No pending tool call with id ${unknownId.toolCallId}.`,
    });
  const missing = [...pending].filter((id) => !byId.has(id));
  if (missing.length)
    throw new HTTPException(400, {
      message: `Missing results for tool calls: ${missing.join(', ')}.`,
    });

  const parts = last.parts.map((part): unknown => {
    if (!isToolUIPart(part) || part.state !== 'input-available') return part;
    const result = byId.get(part.toolCallId);
    if (!result) return part;
    return 'errorText' in result
      ? { ...part, state: 'output-error', errorText: result.errorText }
      : { ...part, state: 'output-available', output: result.output };
  });
  return [...history.slice(0, -1), { ...last, parts }];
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
          tools,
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
          tools,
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
        const history = await validateUIMessages({ messages: stored, tools });
        const patched = applyToolResults(history, body.toolResults);
        const checked = await safeValidateUIMessages({
          messages: patched,
          tools,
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

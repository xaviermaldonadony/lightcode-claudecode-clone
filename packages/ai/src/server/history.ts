import { isToolUIPart, safeValidateUIMessages, validateUIMessages, type UIMessage } from 'ai';
import { z } from 'zod';
import type { SendMessageBody, ToolResult } from '../protocol';
import { toolDefinitions } from '../tools/registry';
import { withModePart } from './mode-part';

// The client sent something that is malformed or doesn't fit the stored history. The route turns this into an HTTP error.
export class ChatRequestError extends Error {
  constructor(
    // 'invalid': fails the message schema. 'not-waiting': no tool call needs a result.
    // 'mismatch': the ids don't match the waiting calls.
    readonly reason: 'invalid' | 'not-waiting' | 'mismatch',
    message: string,
    // What Zod found, with paths starting at the request body.
    readonly issues: z.core.$ZodIssue[] = [],
  ) {
    super(message);
    this.name = 'ChatRequestError';
  }
}

// The session's messages with the request applied: a new user message added, or tool results filled in.
// Throws ChatRequestError for a bad request. Stored history that no longer validates is a server
// problem, so it throws the SDK's own error instead.
export async function prepareMessages(
  stored: unknown[],
  body: SendMessageBody,
): Promise<{ messages: UIMessage[]; newMessage?: UIMessage }> {
  if ('message' in body) {
    // Check the new message alone first, so its mistakes aren't mixed up with the history's.
    const checked = await safeValidateUIMessages({ messages: [body.message], tools: toolDefinitions });
    if (!checked.success) {
      // The SDK wraps a ZodError whose paths start at the array index; swap that for "message".
      const { cause } = checked.error;
      const issues = cause instanceof z.ZodError ? cause.issues.map((i) => ({ ...i, path: ['message', ...i.path.slice(1)] })) : [];
      throw new ChatRequestError('invalid', 'Invalid message.', issues);
    }
    const added = checked.data.map((message) => withModePart(message, body.mode));
    const messages = await validateUIMessages({ messages: [...stored, ...added], tools: toolDefinitions });
    return { messages, newMessage: messages.at(-1) };
  }

  // validateUIMessages rejects an empty list, which is what a new session has.
  const history = stored.length ? await validateUIMessages({ messages: stored, tools: toolDefinitions }) : [];
  const patched = applyToolResults(history, body.toolResults);
  const checked = await safeValidateUIMessages({ messages: patched, tools: toolDefinitions });
  if (!checked.success) throw new ChatRequestError('invalid', 'Invalid tool results.');
  return { messages: checked.data };
}

// Fills in the results the CLI sent for the tool calls the last assistant message is waiting on.
// Anything else in the history stays as stored, so a client can't rewrite it.
export function applyToolResults(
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
    throw new ChatRequestError('not-waiting', 'No tool calls are waiting for results.');
  }
  const byId = new Map(results.map((result) => [result.toolCallId, result]));
  const unknownId = results.find((result) => !pending.has(result.toolCallId));
  if (unknownId)
    throw new ChatRequestError('mismatch', `No pending tool call with id ${unknownId.toolCallId}.`);
  const missing = [...pending].filter((id) => !byId.has(id));
  if (missing.length)
    throw new ChatRequestError('mismatch', `Missing results for tool calls: ${missing.join(', ')}.`);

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

import { isToolUIPart, type UIMessage } from 'ai';
import type { ToolResult } from '../protocol';

// The client's tool results don't fit the stored history. The route turns this into an HTTP error.
export class ToolResultsError extends Error {
  constructor(
    // 'not-waiting': no tool call needs a result. 'mismatch': the ids don't match the waiting calls.
    readonly reason: 'not-waiting' | 'mismatch',
    message: string,
  ) {
    super(message);
    this.name = 'ToolResultsError';
  }
}

const finishedToolStates = new Set([
  'output-available',
  'output-error',
  'output-denied',
]);

// A cancelled reply can stop mid-tool (e.g. the user quit before approving). The database keeps that
// call, but Claude rejects a call without a result, so leave unfinished ones out of the prompt,
// along with any message that has nothing left in it.
export function withoutUnfinishedToolCalls(messages: UIMessage[]): UIMessage[] {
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
    throw new ToolResultsError('not-waiting', 'No tool calls are waiting for results.');
  }
  const byId = new Map(results.map((result) => [result.toolCallId, result]));
  const unknownId = results.find((result) => !pending.has(result.toolCallId));
  if (unknownId)
    throw new ToolResultsError('mismatch', `No pending tool call with id ${unknownId.toolCallId}.`);
  const missing = [...pending].filter((id) => !byId.has(id));
  if (missing.length)
    throw new ToolResultsError('mismatch', `Missing results for tool calls: ${missing.join(', ')}.`);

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

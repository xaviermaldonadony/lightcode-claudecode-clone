import { describe, expect, test } from 'bun:test';
import type { UIMessage } from 'ai';
import { applyToolResults, ToolResultsError, withoutUnfinishedToolCalls } from './history';

const user: UIMessage = { id: 'u', role: 'user', parts: [{ type: 'text', text: 'hi' }] };

function waiting(toolCallId: string): UIMessage['parts'][number] {
  return { type: 'tool-read_file', toolCallId, state: 'input-available', input: { path: 'a' } };
}

function assistant(...parts: UIMessage['parts']): UIMessage {
  return { id: 'a', role: 'assistant', parts: [{ type: 'step-start' }, ...parts] };
}

function reasonOf(run: () => unknown) {
  try {
    run();
  } catch (error) {
    if (error instanceof ToolResultsError) return error.reason;
    throw error;
  }
  return null;
}

describe('applyToolResults', () => {
  test('fills in outputs and errors, leaving the rest as stored', () => {
    const history = [user, assistant(waiting('1'), waiting('2'))];
    const patched = applyToolResults(history, [
      { toolCallId: '2', errorText: 'nope' },
      { toolCallId: '1', output: 'text' },
    ]);
    expect(patched).toEqual([
      user,
      {
        id: 'a',
        role: 'assistant',
        parts: [
          { type: 'step-start' },
          { ...waiting('1'), state: 'output-available', output: 'text' },
          { ...waiting('2'), state: 'output-error', errorText: 'nope' },
        ],
      },
    ]);
  });

  test('refuses results when no call is waiting', () => {
    const results = [{ toolCallId: '1', output: 'x' }];
    expect(reasonOf(() => applyToolResults([], results))).toBe('not-waiting');
    expect(reasonOf(() => applyToolResults([user], results))).toBe('not-waiting');
    const done = applyToolResults([user, assistant(waiting('1'))], results) as UIMessage[];
    expect(reasonOf(() => applyToolResults(done, results))).toBe('not-waiting');
  });

  test('refuses unknown and missing ids', () => {
    const history = [user, assistant(waiting('1'), waiting('2'))];
    const one = { toolCallId: '1', output: 'x' };
    expect(reasonOf(() => applyToolResults(history, [one, { toolCallId: '9', output: 'x' }]))).toBe('mismatch');
    expect(reasonOf(() => applyToolResults(history, [one]))).toBe('mismatch');
  });
});

test('withoutUnfinishedToolCalls drops unfinished calls and messages left empty', () => {
  const text = { type: 'text' as const, text: 'ok' };
  expect(withoutUnfinishedToolCalls([user, assistant(waiting('1')), assistant(text, waiting('2'))])).toEqual([
    user,
    assistant(text),
  ]);
});

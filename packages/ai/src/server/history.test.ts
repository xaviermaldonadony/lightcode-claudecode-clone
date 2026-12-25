import { describe, expect, test } from 'bun:test';
import type { UIMessage } from 'ai';
import { applyToolResults, ChatRequestError, prepareMessages } from './history';
import { toModelMessages } from './stream-reply';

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
    if (error instanceof ChatRequestError) return error.reason;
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

describe('prepareMessages', () => {
  const mode = 'build' as const;
  const environment = { cwd: '/w', platform: 'darwin' };
  const failure = (stored: unknown[], body: Parameters<typeof prepareMessages>[1]) =>
    prepareMessages(stored, body).then(
      () => null,
      (error: unknown) => error,
    );

  test('adds a new user message to the history', async () => {
    const message = { id: 'n', role: 'user' as const, parts: [{ type: 'text', text: 'next' }] };
    const { messages, newMessage } = await prepareMessages([user], { message, mode, environment });
    expect(messages.map(({ id }) => id)).toEqual(['u', 'n']);
    expect(newMessage?.id).toBe('n');
  });

  test('accepts a plan message after calls to tools plan mode lacks', async () => {
    const wrote = {
      type: 'tool-write_file' as const,
      toolCallId: '1',
      state: 'output-available' as const,
      input: { path: 'a', content: 'b' },
      output: 'ok',
    };
    const message = { id: 'n', role: 'user' as const, parts: [{ type: 'text', text: 'next' }] };
    const { messages } = await prepareMessages([user, assistant(wrote)], { message, mode: 'plan', environment });
    expect(messages).toHaveLength(3);
  });

  test('points at the bad part of an invalid message', async () => {
    const message = { id: 'n', role: 'user' as const, parts: [{ type: 'text' }] };
    const error = await failure([user], { message, mode, environment });
    expect(error).toMatchObject({ reason: 'invalid' });
    expect(error instanceof ChatRequestError && error.issues[0]?.path.slice(0, 2)).toEqual(['message', 'parts']);
  });

  test('fills in tool results, and refuses them in a new session', async () => {
    const toolResults = [{ toolCallId: '1', output: 'x' }];
    const { messages, newMessage } = await prepareMessages([user, assistant(waiting('1'))], { toolResults, mode, environment });
    expect(messages[1]?.parts[1]).toMatchObject({ state: 'output-available', output: 'x' });
    expect(newMessage).toBeUndefined();
    expect(await failure([], { toolResults, mode, environment })).toMatchObject({ reason: 'not-waiting' });
  });

  test('bad stored history is not blamed on the client', async () => {
    const message = { id: 'n', role: 'user' as const, parts: [{ type: 'text', text: 'next' }] };
    const error = await failure([{ id: 'x', role: 'user', parts: [{ type: 'text' }] }], { message, mode, environment });
    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(ChatRequestError);
  });
});

test('the mode of each user message is saved with it and shown to the model', async () => {
  const forged = { type: 'data-mode', data: { mode: 'build' } };
  const message = { id: 'n', role: 'user' as const, parts: [forged, { type: 'text', text: 'next' }] };
  const { messages, newMessage } = await prepareMessages([user], {
    message,
    mode: 'plan',
    environment: { cwd: '/w', platform: 'darwin' },
  });
  expect(newMessage?.parts).toEqual([
    { type: 'data-mode', data: { mode: 'plan' } },
    { type: 'text', text: 'next' },
  ]);
  expect((await toModelMessages(messages)).at(-1)).toEqual({
    role: 'user',
    content: [
      { type: 'text', text: '[Mode: PLAN]' },
      { type: 'text', text: 'next' },
    ],
  });
});

test('toModelMessages drops unfinished tool calls and messages left empty', async () => {
  const text = { type: 'text' as const, text: 'ok' };
  expect(await toModelMessages([user, assistant(waiting('1')), assistant(text, waiting('2'))])).toEqual([
    { role: 'user', content: [{ type: 'text', text: 'hi' }] },
    { role: 'assistant', content: [{ type: 'text', text: 'ok' }] },
  ]);
});

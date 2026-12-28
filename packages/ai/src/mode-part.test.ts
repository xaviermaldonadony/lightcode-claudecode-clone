import { expect, test } from 'bun:test';
import { getMessageMode } from './mode-part';

test('getMessageMode reads the mode part and ignores missing or unknown modes', () => {
  const message = (mode?: string) => ({
    id: '1',
    role: 'user' as const,
    parts: [...(mode ? [{ type: 'data-mode' as const, data: { mode } }] : []), { type: 'text' as const, text: 'hi' }],
  });
  expect(getMessageMode(message('plan'))).toBe('plan');
  expect(getMessageMode(message())).toBeUndefined();
  expect(getMessageMode(message('gone'))).toBeUndefined();
});

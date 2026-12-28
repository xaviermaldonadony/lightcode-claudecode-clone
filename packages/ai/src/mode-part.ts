import type { UIMessage } from 'ai';
import { z } from 'zod';
import type { Mode } from './modes';
import { modeSchema } from './protocol';

// The data part that records which mode a user message was sent in.
export const modePartSchema = z.object({ type: z.literal('data-mode'), data: z.object({ mode: modeSchema }) });

// The mode a message was sent in; undefined if it has no mode part, or names a mode that no longer exists.
export function getMessageMode(message: UIMessage): Mode | undefined {
  for (const part of message.parts) {
    const parsed = modePartSchema.safeParse(part);
    if (parsed.success) return parsed.data.data.mode;
  }
  return undefined;
}

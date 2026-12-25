import type { UIMessage } from 'ai';
import { z } from 'zod';
import { modes, type Mode } from '../modes';
import { modeSchema } from '../protocol';

// Records in each user message which mode its turn runs in. Without it the model can't tell that an earlier
// edit was made in BUILD, and apologizes for it in PLAN. Saved with the message's parts; the CLI doesn't show it.
const modePartSchema = z.object({ type: z.literal('data-mode'), data: z.object({ mode: modeSchema }) });

// Replaces any mode part already in the message, so a client can't send its own.
export function withModePart(message: UIMessage, mode: Mode): UIMessage {
  const parts = message.parts.filter((part) => part.type !== 'data-mode');
  return { ...message, parts: [{ type: 'data-mode', data: { mode } }, ...parts] };
}

// The part as the model sees it; undefined (left out) for any other data part, or a mode that no longer exists.
export function modePartToText(part: unknown) {
  const parsed = modePartSchema.safeParse(part);
  return parsed.success ? { type: 'text' as const, text: `[Mode: ${modes[parsed.data.data.mode].label}]` } : undefined;
}

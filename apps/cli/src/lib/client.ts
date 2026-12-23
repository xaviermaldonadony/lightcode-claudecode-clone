import { hc } from 'hono/client';
import type { CodingMessage } from '@lightcode/server/agent';
import type { AppType } from '@lightcode/server/app';
import { toolDefinitions } from '@lightcode/tools';
import { validateUIMessages } from 'ai';
import { z } from 'zod';
import { SERVER_URL } from './env';

export const client = hc<AppType>(SERVER_URL);

// Every server error is { success: false, message }.
const errorSchema = z.object({ message: z.string() });

async function errorFrom(res: { status: number; json(): Promise<unknown> }): Promise<Error> {
  const parsed = errorSchema.safeParse(await res.json().catch(() => null));
  return new Error(parsed.success ? parsed.data.message : `Request failed (${res.status}).`);
}

const createdSessionSchema = z.object({ id: z.string(), title: z.string() });
export type CreatedSession = z.infer<typeof createdSessionSchema>;

// The server picks the id and builds the title from the prompt.
export async function createSession(prompt: string): Promise<CreatedSession> {
  const res = await client.api.sessions.$post({ json: { prompt } });
  if (!res.ok) throw await errorFrom(res);
  return createdSessionSchema.parse(await res.json());
}

const sessionSchema = z.object({ id: z.string(), title: z.string(), messages: z.array(z.unknown()) });
export type Session = { id: string; title: string; messages: CodingMessage[] };

// The session with its saved messages; throws "Session not found." for an unknown id.
export async function getSession(id: string): Promise<Session> {
  const res = await client.api.sessions[':id'].$get({ param: { id } });
  if (!res.ok) throw await errorFrom(res);
  const session = sessionSchema.parse(await res.json());
  // validateUIMessages rejects an empty array, and a new session has no messages yet.
  const messages = session.messages.length ? await validateUIMessages<CodingMessage>({ messages: session.messages, tools: toolDefinitions }) : [];
  return { ...session, messages };
}

// Used by useChat on the chat screen. RPC type-checks the path only;
// the AI SDK sends the request with its own fetch, so body and response are untyped.
export function sessionMessagesUrl(id: string): string {
  return client.api.sessions[':id'].messages.$url({ param: { id } }).toString();
}

import type { UIMessage } from 'ai';
import { db } from './db';

type Usage = { inputTokens?: number; outputTokens?: number };

export type RunEnd = {
  runId: number;
  status: 'completed' | 'failed' | 'cancelled';
  error?: string;
  finishReason?: string;
  usage?: Usage;
  // The assistant reply; skipped when it has no content.
  message?: UIMessage;
};

// UIMessage parts are plain JSON; the round trip drops undefined fields, which Prisma rejects.
function toJson(value: unknown) {
  return JSON.parse(JSON.stringify(value));
}

function titleFrom(prompt: string): string {
  return prompt.replace(/\s+/g, ' ').trim().slice(0, 80) || 'New session';
}

// A reply with only step boundaries (e.g. the request failed at once) has nothing to keep.
function hasContent(message: UIMessage): boolean {
  return message.parts.some((part) => part.type !== 'step-start');
}

// The session's messages in order, without replies from failed runs.
// Returned unvalidated: the route runs validateUIMessages on them.
export async function loadHistory(sessionId: string) {
  const rows = await db.message.findMany({
    where: {
      run: { sessionId },
      NOT: { role: 'assistant', run: { status: 'failed' } },
    },
    orderBy: [{ runId: 'asc' }, { seq: 'asc' }],
    select: { id: true, role: true, parts: true },
  });
  return rows;
}

// The server creates every session (the client never picks the id); the title comes from the first prompt.
export async function createSession(prompt: string) {
  return db.session.create({ data: { title: titleFrom(prompt) }, select: { id: true, title: true } });
}

export async function sessionExists(id: string): Promise<boolean> {
  return (await db.session.count({ where: { id } })) > 0;
}

// The session and its messages (unvalidated, like loadHistory), or null when it doesn't exist.
export async function getSession(id: string) {
  const session = await db.session.findUnique({ where: { id }, select: { id: true, title: true } });
  if (!session) return null;
  return { ...session, messages: await loadHistory(id) };
}

// Starts a run in an existing session (check with sessionExists first) and saves its user message.
// A run that only continues the last assistant message (after the CLI ran its tools) has no new user message.
export async function startRun({
  sessionId,
  model,
  message,
}: {
  sessionId: string;
  model: string;
  message?: UIMessage;
}): Promise<number> {
  return db.$transaction(async (tx) => {
    await tx.session.update({ where: { id: sessionId }, data: { updatedAt: new Date() } });
    const run = await tx.run.create({
      data: {
        sessionId,
        model,
        messages: message ? { create: { id: message.id, role: 'user', parts: toJson(message.parts) } } : undefined,
      },
    });
    return run.id;
  });
}

export async function finishRun({ runId, status, error, finishReason, usage, message }: RunEnd) {
  await db.$transaction(async (tx) => {
    await tx.run.update({
      where: { id: runId },
      data: {
        status,
        error,
        finishReason,
        inputTokens: usage?.inputTokens,
        outputTokens: usage?.outputTokens,
        endedAt: new Date(),
      },
    });
    if (message && hasContent(message)) {
      // A run that continues an assistant message (after tool results) has the same id: update it in place.
      const parts = toJson(message.parts);
      await tx.message.upsert({
        where: { id: message.id },
        create: { id: message.id, runId, role: 'assistant', parts },
        update: { parts },
      });
    }
  });
}

export async function failRun(runId: number, error: string) {
  await finishRun({ runId, status: 'failed', error });
}

// Runs left 'running' by a crash or restart can never finish; call once at startup.
export async function failStaleRuns() {
  const { count } = await db.run.updateMany({
    where: { status: 'running' },
    data: { status: 'failed', error: 'Server stopped before the reply finished.', endedAt: new Date() },
  });
  if (count > 0) console.log(`Marked ${count} unfinished run(s) as failed.`);
}

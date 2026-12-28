import { getMessageMode, modeSchema, type Mode } from '@lightcode/ai';
import { useCodingChat } from '@lightcode/ai/client';
import { TextAttributes } from '@opentui/core';
import { useKeyboard } from '@opentui/react';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useParams } from 'react-router';
import { z } from 'zod';
import { ChatLayout } from '../components/chat-layout';
import { ChatMessage } from '../components/chat-message';
import { PromptInput } from '../components/prompt-input';
import { getSession, sessionMessagesUrl, type Session } from '../lib/client';
import { useMode } from '../lib/use-mode';

// Set by the home screen for a new session: the prompt to send as its first message, and the mode to start in.
export const chatStateSchema = z.object({ prompt: z.string().trim().min(1).optional(), mode: modeSchema.optional() });
export type ChatState = z.infer<typeof chatStateSchema>;

const chatParamsSchema = z.object({ id: z.string().min(1) });

type Loaded = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; session: Session };

// /sessions/:id. Loads the session first: useChat reads its initial messages only on mount.
export function ChatScreen() {
  const params = chatParamsSchema.safeParse(useParams());
  const id = params.success ? params.data.id : null;
  const state = chatStateSchema.safeParse(useLocation().state);
  const { prompt, mode }: ChatState = state.success ? state.data : {};

  const [loaded, setLoaded] = useState<Loaded>({ status: 'loading' });

  useEffect(() => {
    if (!id) return;
    // Ignore a response that arrives after leaving or switching sessions.
    let cancelled = false;
    setLoaded({ status: 'loading' });
    getSession(id).then(
      (session) => !cancelled && setLoaded({ status: 'ready', session }),
      (e: unknown) => !cancelled && setLoaded({ status: 'error', message: e instanceof Error ? e.message : String(e) }),
    );
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (!id || loaded.status !== 'ready') {
    return (
      <box alignItems='center' justifyContent='center' flexGrow={1} paddingX={2}>
        {!id && <text fg='red'>Missing session id</text>}
        {id && loaded.status === 'loading' && <text attributes={TextAttributes.DIM}>Loading...</text>}
        {id && loaded.status === 'error' && <text fg='red'>{loaded.message}</text>}
      </box>
    );
  }

  // key: a different session gets a fresh useChat with its own history.
  return <ChatSession key={loaded.session.id} session={loaded.session} prompt={prompt} initialMode={mode} />;
}

type ChatSessionProps = { session: Session; prompt?: string; initialMode?: Mode };

function ChatSession({ session, prompt, initialMode }: ChatSessionProps) {
  // For the next message; a running turn keeps the mode it was sent with (chat.turnMode).
  // A resumed session starts in the mode of the last message the user sent.
  const lastUserMessage = session.messages.findLast((message) => message.role === 'user');
  const mode = useMode({ initial: initialMode ?? (lastUserMessage && getMessageMode(lastUserMessage)) });
  const chat = useCodingChat({
    sessionId: session.id,
    initialMessages: session.messages,
    api: sessionMessagesUrl(session.id),
    cwd: process.cwd(),
  });

  // Send the home screen's prompt once, and only into an empty session, so revisiting never resends it.
  const sent = useRef(false);
  useEffect(() => {
    if (!prompt || sent.current || session.messages.length > 0) return;
    sent.current = true;
    chat.send(prompt, mode);
  }, [prompt, mode, chat, session.messages.length]);

  // The textarea holds focus, so use Enter/Esc (not bare letters). While a tool waits for approval,
  // Enter runs it and Esc refuses it; otherwise Esc stops the reply and any running tools.
  useKeyboard((key) => {
    if (chat.awaiting) {
      if (key.name === 'return') return chat.approve();
      if (key.name === 'escape') return chat.deny();
    }
    if (key.name === 'escape' && chat.busy) chat.stop();
  });

  function handleSubmit(text: string) {
    // Keep the input text while a reply is in flight.
    if (!chat.send(text, mode)) return false;
  }

  return (
    <box flexGrow={1} paddingLeft={6} paddingRight={2} paddingY={1}>
      <ChatLayout
        footer={
          <>
            {chat.status === 'submitted' && <text attributes={TextAttributes.DIM}>Thinking...</text>}
            {chat.status === 'streaming' && <text attributes={TextAttributes.DIM}>Esc to stop</text>}
            {chat.awaiting && (
              <text fg='yellow'>{`Run ${chat.awaiting.toolName}: ${chat.awaiting.summary}?  Enter to run, Esc to refuse`}</text>
            )}
            <PromptInput
              mode={mode}
              modePending={chat.busy && chat.turnMode !== mode}
              onSubmit={handleSubmit}
              placeholder='Ask a follow-up...'
            />
          </>
        }
      >
        <text attributes={TextAttributes.DIM}>{session.title}</text>
        {chat.messages.map((message) => (
          <ChatMessage key={message.id} message={message} toolActivity={chat.toolActivity} idle={!chat.streaming} />
        ))}
        {/* Request and stream errors both land here; useChat has no error message part. */}
        {chat.error && <text fg='red'>{chat.error.message}</text>}
      </ChatLayout>
    </box>
  );
}

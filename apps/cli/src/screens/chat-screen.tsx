import { useChat } from '@ai-sdk/react';
import { TextAttributes } from '@opentui/core';
import { useKeyboard } from '@opentui/react';
import { DefaultChatTransport } from 'ai';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useParams } from 'react-router';
import { z } from 'zod';
import { ChatLayout } from '../components/chat-layout';
import { ChatMessage } from '../components/chat-message';
import { PromptInput } from '../components/prompt-input';
import { getSession, sessionMessagesUrl, type Session } from '../lib/client';

// Set by the home screen for a new session: the prompt to send as its first message.
export const chatStateSchema = z.object({ prompt: z.string().trim().min(1).optional() });
export type ChatState = z.infer<typeof chatStateSchema>;

const chatParamsSchema = z.object({ id: z.string().min(1) });

type Loaded = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; session: Session };

// /sessions/:id. Loads the session first: useChat reads its initial messages only on mount.
export function ChatScreen() {
  const params = chatParamsSchema.safeParse(useParams());
  const id = params.success ? params.data.id : null;
  const state = chatStateSchema.safeParse(useLocation().state);
  const prompt = state.success ? state.data.prompt : undefined;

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
  return <ChatSession key={loaded.session.id} session={loaded.session} prompt={prompt} />;
}

type ChatSessionProps = { session: Session; prompt?: string };

function ChatSession({ session, prompt }: ChatSessionProps) {
  // The server loads the history, so send only the new message.
  // Keep this body in sync with sendMessageSchema in apps/server/src/routes/sessions.ts.
  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: sessionMessagesUrl(session.id),
        prepareSendMessagesRequest: ({ messages }) => ({ body: { message: messages.at(-1) } }),
      }),
    [session.id],
  );

  const { messages, sendMessage, status, error, stop } = useChat({
    id: session.id,
    messages: session.messages,
    transport,
  });
  const busy = status === 'submitted' || status === 'streaming';

  // Send the home screen's prompt once, and only into an empty session, so revisiting never resends it.
  const sent = useRef(false);
  useEffect(() => {
    if (!prompt || sent.current || session.messages.length > 0) return;
    sent.current = true;
    void sendMessage({ text: prompt });
  }, [prompt, sendMessage, session.messages.length]);

  // The textarea holds focus, so use Esc (not a bare letter) to stop a reply.
  useKeyboard((key) => {
    if (key.name === 'escape' && busy) void stop();
  });

  function handleSubmit(text: string) {
    // Keep the input text while a reply is in flight.
    if (busy) return false;
    void sendMessage({ text });
  }

  return (
    <box flexGrow={1} paddingLeft={6} paddingRight={2} paddingY={1}>
      <ChatLayout
        footer={
          <>
            {status === 'submitted' && <text attributes={TextAttributes.DIM}>Thinking...</text>}
            {status === 'streaming' && <text attributes={TextAttributes.DIM}>Esc to stop</text>}
            <PromptInput onSubmit={handleSubmit} placeholder='Ask a follow-up...' />
          </>
        }
      >
        <text attributes={TextAttributes.DIM}>{session.title}</text>
        {messages.map((message) => (
          <ChatMessage key={message.id} message={message} />
        ))}
        {/* Request and stream errors both land here; useChat has no error message part. */}
        {error && <text fg='red'>{error.message}</text>}
      </ChatLayout>
    </box>
  );
}

import { useChat } from '@ai-sdk/react';
import { TextAttributes } from '@opentui/core';
import { useKeyboard } from '@opentui/react';
import { DefaultChatTransport } from 'ai';
import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';
import { z } from 'zod';
import { ChatLayout } from '../components/chat-layout';
import { ChatMessage } from '../components/chat-message';
import { PromptInput } from '../components/prompt-input';
import { chatUrl } from '../lib/client';

export const chatStateSchema = z.object({ prompt: z.string().trim().min(1) });
export type ChatState = z.infer<typeof chatStateSchema>;

// Messages live only in useChat state; the server is stateless and gets the full history each turn.
const transport = new DefaultChatTransport({ api: chatUrl });

export function ChatScreen() {
  const parsed = chatStateSchema.safeParse(useLocation().state);
  const prompt = parsed.success ? parsed.data.prompt : null;

  const { messages, sendMessage, status, error, stop } = useChat({ transport });
  const busy = status === 'submitted' || status === 'streaming';

  // Send the prompt from route state once; the ref guards against re-runs.
  const sent = useRef(false);
  useEffect(() => {
    if (!prompt || sent.current) return;
    sent.current = true;
    void sendMessage({ text: prompt });
  }, [prompt, sendMessage]);

  // The textarea holds focus, so use Esc (not a bare letter) to stop a reply.
  useKeyboard((key) => {
    if (key.name === 'escape' && busy) void stop();
  });

  function handleSubmit(text: string) {
    // Keep the input text while a reply is in flight.
    if (busy) return false;
    void sendMessage({ text });
  }

  if (!prompt) {
    return (
      <box alignItems='center' justifyContent='center' flexGrow={1} paddingX={2}>
        <text attributes={TextAttributes.DIM}>No prompt</text>
      </box>
    );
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
        {messages.map((message) => (
          <ChatMessage key={message.id} message={message} />
        ))}
        {/* Request and stream errors both land here; useChat has no error message part. */}
        {error && <text fg='red'>{error.message}</text>}
      </ChatLayout>
    </box>
  );
}

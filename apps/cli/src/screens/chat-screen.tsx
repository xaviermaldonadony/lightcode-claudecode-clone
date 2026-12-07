import { useCompletion } from '@ai-sdk/react';
import { TextAttributes } from '@opentui/core';
import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';
import { z } from 'zod';
import { llmUrl } from '../lib/client';

export const chatStateSchema = z.object({ prompt: z.string().trim().min(1) });
export type ChatState = z.infer<typeof chatStateSchema>;

export function ChatScreen() {
  const parsed = chatStateSchema.safeParse(useLocation().state);
  const prompt = parsed.success ? parsed.data.prompt : null;

  // The server streams plain text (createTextStreamResponse), not the data protocol.
  const { completion, complete, error, isLoading } = useCompletion({
    api: llmUrl,
    streamProtocol: 'text',
  });

  // Submit the prompt from route state once; the ref guards against re-runs.
  const sent = useRef(false);
  useEffect(() => {
    if (!prompt || sent.current) return;
    sent.current = true;
    void complete(prompt);
  }, [prompt, complete]);

  if (!prompt) {
    return (
      <box alignItems='center' justifyContent='center' flexGrow={1} paddingX={2}>
        <text attributes={TextAttributes.DIM}>No prompt</text>
      </box>
    );
  }

  return (
    <box alignItems='center' justifyContent='center' flexGrow={1} paddingX={2}>
      <box flexDirection='column' gap={1} width='100%' maxWidth={72}>
        <box border borderStyle='rounded' paddingX={1} title='You'>
          <text>{prompt}</text>
        </box>
        <box border borderStyle='rounded' paddingX={1} title='LightCode'>
          {isLoading && !completion ? (
            <text attributes={TextAttributes.DIM}>Thinking...</text>
          ) : (
            <text>{completion}</text>
          )}
        </box>
        {error && <text fg='red'>{error.message}</text>}
      </box>
    </box>
  );
}

import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  generateId,
  toUIMessageStream,
  type LanguageModelUsage,
  type UIMessage,
} from 'ai';
import type { Mode } from '../modes';
import type { Environment } from '../protocol';
import { codingAgent } from './agent';
import { modePartToText } from './mode-part';

// How a reply ended, for the caller to save.
export type ReplyEnd = {
  status: 'completed' | 'failed' | 'cancelled';
  error?: string;
  finishReason?: string;
  // Only known for a completed reply.
  usage?: LanguageModelUsage;
  message: UIMessage;
};

type StreamReplyOptions = {
  messages: UIMessage[];
  mode: Mode;
  environment: Environment;
  // Stops the model, e.g. when the client disconnects.
  abortSignal: AbortSignal;
  onFinish: (end: ReplyEnd) => Promise<void>;
};

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// The history as the model sees it. A cancelled reply can stop mid-tool (e.g. the user quit before
// approving). The database keeps that call, but Claude rejects a call without a result, so drop it here.
export function toModelMessages(messages: UIMessage[]) {
  return convertToModelMessages(messages, { ignoreIncompleteToolCalls: true, convertDataPart: modePartToText });
}

// Runs the agent on the session's messages and streams its reply as the HTTP response useChat expects.
export async function streamReply({ messages, mode, environment, abortSignal, onFinish }: StreamReplyOptions): Promise<Response> {
  // Set by the agent's onEnd, which runs before the UI stream's onEnd. Stays unset on failure or cancel.
  let usage: LanguageModelUsage | undefined;
  const result = await codingAgent.stream({
    messages: await toModelMessages(messages),
    options: { mode, environment },
    abortSignal,
    onEnd: (event) => {
      usage = event.totalUsage;
    },
  });
  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      // Send the real error text instead of the SDK's generic "An error occurred.".
      onError: errorText,
      originalMessages: messages,
      // Server-side id, so the saved reply and the one the CLI shows match.
      generateMessageId: generateId,
      onEnd: async ({ responseMessage: message, outcome, isAborted, isCancelled, finishReason }) => {
        if (outcome.status === 'completed') {
          await onFinish({ status: 'completed', finishReason, usage, message });
        } else if (isAborted || isCancelled) {
          await onFinish({ status: 'cancelled', finishReason, message });
        } else {
          const error = outcome.status === 'failed' ? errorText(outcome.error) : 'Reply ended unexpectedly.';
          await onFinish({ status: 'failed', error, finishReason, message });
        }
      },
    }),
  });
}

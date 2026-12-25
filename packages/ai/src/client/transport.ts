import { DefaultChatTransport, isToolUIPart } from 'ai';
import type { CodingMessage } from '../messages';
import type { Mode } from '../modes';
import type { Environment, SendMessageBody, ToolResult } from '../protocol';

type TransportOptions = {
  // The session's messages endpoint.
  api: string;
  // Workspace root, told to the model as text.
  cwd: string;
  // The mode of the current turn.
  getMode: () => Mode;
  // Tool calls whose results the server hasn't seen yet; cleared once they are in a request.
  unsent: Set<string>;
};

// The server loads the history, so send only what is new: the user's message, or the results of the
// tools the last reply asked for. `environment` is prompt text for the model, not an access path.
export function createCodingTransport({ api, cwd, getMode, unsent }: TransportOptions) {
  return new DefaultChatTransport<CodingMessage>({
    api,
    prepareSendMessagesRequest: ({ messages }) => {
      const environment: Environment = {
        cwd,
        platform: process.platform,
        shell: process.env.SHELL,
        date: new Date().toISOString().slice(0, 10),
      };
      const last = messages.at(-1);
      if (last?.role === 'user') {
        unsent.clear();
        return { body: { message: { ...last, role: last.role }, mode: getMode(), environment } satisfies SendMessageBody };
      }
      if (last?.role !== 'assistant') throw new Error('There is no message to send.');
      const toolResults = last.parts.flatMap((part): ToolResult[] => {
        if (!isToolUIPart(part) || !unsent.has(part.toolCallId)) return [];
        // A dynamic part is a call to a tool we don't have, which only ever ends in an error.
        if (part.state === 'output-available' && part.type !== 'dynamic-tool') return [{ toolCallId: part.toolCallId, output: part.output }];
        if (part.state === 'output-error') return [{ toolCallId: part.toolCallId, errorText: part.errorText }];
        return [];
      });
      unsent.clear();
      return { body: { toolResults, mode: getMode(), environment } satisfies SendMessageBody };
    },
  });
}

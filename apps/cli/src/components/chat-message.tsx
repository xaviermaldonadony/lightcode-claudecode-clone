import { TextAttributes } from '@opentui/core';
import type { UIMessage } from 'ai';
import type { ToolActivity } from '../lib/use-tool-runner';
import { ChatMessagePart } from './chat-message-part';

type ChatMessageProps = {
  message: UIMessage;
  // Tool calls that are waiting for approval or running on this machine, by tool call id.
  toolActivity: ReadonlyMap<string, ToolActivity>;
  // No reply is streaming: a tool call with no result and no activity was cut off.
  idle: boolean;
};

// A role label followed by the message parts (text, reasoning, tools, ...).
export function ChatMessage({ message, toolActivity, idle }: ChatMessageProps) {
  return (
    <box flexDirection='column'>
      <text attributes={TextAttributes.BOLD}>{message.role === 'user' ? 'You' : 'LightCode'}</text>
      {message.parts.map((part, index) => (
        <ChatMessagePart key={index} part={part} toolActivity={toolActivity} idle={idle} />
      ))}
    </box>
  );
}

import { TextAttributes } from '@opentui/core';
import type { UIMessage } from 'ai';
import { ChatMessagePart } from './chat-message-part';

type ChatMessageProps = {
  message: UIMessage;
};

// A role label followed by the message parts (text, reasoning, tools, ...).
export function ChatMessage({ message }: ChatMessageProps) {
  return (
    <box flexDirection='column'>
      <text attributes={TextAttributes.BOLD}>{message.role === 'user' ? 'You' : 'LightCode'}</text>
      {message.parts.map((part, index) => (
        <ChatMessagePart key={index} part={part} />
      ))}
    </box>
  );
}

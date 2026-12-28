import { defaultMode, getMessageMode } from '@lightcode/ai';
import type { UIMessage } from 'ai';
import type { ToolActivity } from '@lightcode/ai/client';
import { SplitBorder } from './border';
import { ChatMessagePart } from './chat-message-part';
import { modeColors } from './mode-indicator';
import { INPUT_BG } from './prompt-input';

type ChatMessageProps = {
  message: UIMessage;
  // Tool calls that are waiting for approval or running on this machine, by tool call id.
  toolActivity: ReadonlyMap<string, ToolActivity>;
  // No reply is streaming: a tool call with no result and no activity was cut off.
  idle: boolean;
};

// The message parts (text, reasoning, tools, ...). The user's look like the prompt input, with the bar in
// the color of the mode they were sent in; replies have no border or title.
export function ChatMessage({ message, toolActivity, idle }: ChatMessageProps) {
  const parts = message.parts.map((part, index) => (
    <ChatMessagePart key={index} part={part} toolActivity={toolActivity} idle={idle} />
  ));

  if (message.role === 'user') {
    const accent = modeColors[getMessageMode(message) ?? defaultMode];
    return (
      <box border={['left']} borderColor={accent} customBorderChars={SplitBorder.customBorderChars}>
        <box backgroundColor={INPUT_BG} paddingX={2} paddingY={1}>
          {parts}
        </box>
      </box>
    );
  }

  // Indented to line up with the text inside the user's messages.
  return (
    <box flexDirection='column' paddingLeft={3} gap={1}>
      {parts}
    </box>
  );
}

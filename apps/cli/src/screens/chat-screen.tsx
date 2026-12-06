import { TextAttributes } from '@opentui/core';
import { useLocation } from 'react-router';

export type ChatState = { prompt: string };

export function ChatScreen() {
  const state = useLocation().state as ChatState | null;

  return (
    <box flexDirection='column' flexGrow={1} padding={1}>
      <text fg='cyan' attributes={TextAttributes.BOLD} marginBottom={1}>
        Chat
      </text>
      {state ? <text>&gt; {state.prompt}</text> : <text attributes={TextAttributes.DIM}>No prompt</text>}
    </box>
  );
}

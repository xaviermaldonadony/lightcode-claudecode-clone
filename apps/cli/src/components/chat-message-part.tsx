import { summarizeToolCall, type ToolActivity } from '@lightcode/ai/client';
import {
  getToolName,
  isReasoningUIPart,
  isTextUIPart,
  isToolUIPart,
  type DynamicToolUIPart,
  type ToolUIPart,
  type UIMessage,
} from 'ai';
import type { ReactNode } from 'react';
import { SplitBorder } from './border';

const BAR_COLOR = '#393939';
const MUTED_COLOR = '#808080';
const THINKING_COLOR = '#f5a742';

type ChatMessagePartProps = {
  part: UIMessage['parts'][number];
  toolActivity: ReadonlyMap<string, ToolActivity>;
  idle: boolean;
};

// Sets thinking and tool calls apart from the reply's plain text.
function LeftBar({ children }: { children: ReactNode }) {
  return (
    <box border={['left']} borderColor={BAR_COLOR} customBorderChars={SplitBorder.customBorderChars} paddingLeft={1}>
      {children}
    </box>
  );
}

// Renders text, reasoning and tool parts; other part types (files, sources, data, ...) are ignored.
export function ChatMessagePart({ part, toolActivity, idle }: ChatMessagePartProps) {
  if (isTextUIPart(part)) return <text>{part.text}</text>;
  if (isReasoningUIPart(part)) {
    // No text yet (or none at all): no empty bar.
    const reasoning = part.text.trim();
    if (!reasoning) return null;
    // A part cut off by Esc can stay 'streaming', so idle also ends it.
    const thinking = part.state === 'streaming' && !idle;
    return (
      <LeftBar>
        <box gap={1}>
          <text fg={THINKING_COLOR}>{thinking ? 'Thinking' : 'Thought'}</text>
          <text fg={MUTED_COLOR}>{reasoning}</text>
        </box>
      </LeftBar>
    );
  }
  if (isToolUIPart(part)) {
    return (
      <LeftBar>
        <ToolPart part={part} activity={toolActivity.get(part.toolCallId)} idle={idle} />
      </LeftBar>
    );
  }
  return null;
}

function ToolPart({ part, activity, idle }: { part: ToolUIPart | DynamicToolUIPart; activity?: ToolActivity; idle: boolean }) {
  const failed = part.state === 'output-error';
  const name = getToolName(part);
  // What the tool is working on (a path, or the command), shown next to its name.
  const summary = summarizeToolCall(name, part.input);
  const label = `${name}${summary ? ` ${summary}` : ''}`;
  return (
    <text fg={failed ? 'red' : activity === 'awaiting' ? 'yellow' : MUTED_COLOR}>
      {`${label}: ${toolStatus(part, activity, idle)}`}
    </text>
  );
}

type ToolState = (ToolUIPart | DynamicToolUIPart)['state'];

// One label per tool state; the Record makes a new state in an `ai` upgrade a type error.
const toolStateLabels: Record<ToolState, string> = {
  'input-streaming': 'preparing input...',
  'input-available': 'running...',
  'approval-requested': 'awaiting approval',
  'approval-responded': 'approved',
  'output-available': 'done',
  'output-error': 'error',
  'output-denied': 'denied',
};

// Only some states need more than the static label.
function toolStatus(part: ToolUIPart | DynamicToolUIPart, activity: ToolActivity | undefined, idle: boolean): string {
  if (part.state === 'approval-responded' && !part.approval.approved) return 'rejected';
  if (part.state === 'output-error') return `error: ${part.errorText}`;
  if (part.state === 'input-available') {
    if (activity === 'awaiting') return 'awaiting approval';
    if (activity === 'queued') return 'queued';
    // Not running on this machine and no reply streaming: the session was closed or stopped mid-call.
    if (!activity && idle) return 'interrupted';
  }
  return toolStateLabels[part.state];
}

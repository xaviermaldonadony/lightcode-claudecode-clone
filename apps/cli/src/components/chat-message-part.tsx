import { TextAttributes } from '@opentui/core';
import {
  getToolName,
  isReasoningUIPart,
  isTextUIPart,
  isToolUIPart,
  type DynamicToolUIPart,
  type ToolUIPart,
  type UIMessage,
} from 'ai';

type ChatMessagePartProps = {
  part: UIMessage['parts'][number];
};

// Renders text, reasoning and tool parts; other part types (files, sources, data, ...) are ignored.
export function ChatMessagePart({ part }: ChatMessagePartProps) {
  if (isTextUIPart(part)) return <text>{part.text}</text>;
  if (isReasoningUIPart(part)) return <text attributes={TextAttributes.DIM}>{part.text}</text>;
  if (isToolUIPart(part)) return <ToolPart part={part} />;
  return null;
}

function ToolPart({ part }: { part: ToolUIPart | DynamicToolUIPart }) {
  const failed = part.state === 'output-error';
  return (
    <text fg={failed ? 'red' : undefined} attributes={failed ? undefined : TextAttributes.DIM}>
      {`${getToolName(part)}: ${toolStatus(part)}`}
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

// Only these two states need data from the part; the rest use the static label.
function toolStatus(part: ToolUIPart | DynamicToolUIPart): string {
  if (part.state === 'approval-responded' && !part.approval.approved) return 'rejected';
  if (part.state === 'output-error') return `error: ${part.errorText}`;
  return toolStateLabels[part.state];
}

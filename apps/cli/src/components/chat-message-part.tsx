import { TextAttributes } from '@opentui/core';
import { getExecutor } from '@lightcode/tools/execute';
import {
  getToolName,
  isReasoningUIPart,
  isTextUIPart,
  isToolUIPart,
  type DynamicToolUIPart,
  type ToolUIPart,
  type UIMessage,
} from 'ai';
import type { ToolActivity } from '../lib/use-tool-runner';

type ChatMessagePartProps = {
  part: UIMessage['parts'][number];
  toolActivity: ReadonlyMap<string, ToolActivity>;
  idle: boolean;
};

// Renders text, reasoning and tool parts; other part types (files, sources, data, ...) are ignored.
export function ChatMessagePart({ part, toolActivity, idle }: ChatMessagePartProps) {
  if (isTextUIPart(part)) return <text>{part.text}</text>;
  if (isReasoningUIPart(part)) return <text attributes={TextAttributes.DIM}>{part.text}</text>;
  if (isToolUIPart(part)) return <ToolPart part={part} activity={toolActivity.get(part.toolCallId)} idle={idle} />;
  return null;
}

function ToolPart({ part, activity, idle }: { part: ToolUIPart | DynamicToolUIPart; activity?: ToolActivity; idle: boolean }) {
  const failed = part.state === 'output-error';
  const name = getToolName(part);
  // What the tool is working on (a path, or the command), shown next to its name.
  const summary = getExecutor(name)?.summarize(part.input) ?? '';
  const label = `${name}${summary ? ` ${summary}` : ''}`;
  return (
    <text fg={failed ? 'red' : activity === 'awaiting' ? 'yellow' : undefined} attributes={failed || activity === 'awaiting' ? undefined : TextAttributes.DIM}>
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

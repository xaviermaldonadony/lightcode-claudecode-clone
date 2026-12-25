import { modes, type Mode } from '@lightcode/ai';
import { TextAttributes } from '@opentui/core';

// Every mode needs a color; a missing one is a type error.
const modeColors: Record<Mode, string> = {
  build: '#5fafff',
  plan: '#87d787',
};

type ModeIndicatorProps = {
  mode: Mode;
  // A reply is still running in another mode, so this one starts with the next message.
  pending?: boolean;
};

// The line under the prompt input: the mode of the next message.
export function ModeIndicator({ mode, pending = false }: ModeIndicatorProps) {
  return (
    <box flexDirection='row' flexShrink={0} gap={2} paddingX={1} paddingTop={1}>
      <text fg={modeColors[mode]} attributes={TextAttributes.BOLD}>
        {modes[mode].label}
      </text>
      <text attributes={TextAttributes.DIM}>{pending ? 'applies to your next message' : 'Shift+Tab to switch'}</text>
    </box>
  );
}

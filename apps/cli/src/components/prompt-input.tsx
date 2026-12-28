import type { Mode } from '@lightcode/ai';
import type { KeyBinding, TextareaRenderable } from '@opentui/core';
import { useTerminalDimensions } from '@opentui/react';
import { useRef } from 'react';
import { z } from 'zod';
import { EmptyBorder, SplitBorder } from './border';
import { ModeHint, ModeIndicator, modeColors } from './mode-indicator';

// Enter submits; Shift+Enter, Alt+Enter or Ctrl+J insert a newline.
// Shift+Enter is only detected by terminals with the Kitty keyboard protocol.
const keyBindings: KeyBinding[] = [
  { name: 'return', action: 'submit' },
  { name: 'return', shift: true, action: 'newline' },
  { name: 'return', meta: true, action: 'newline' },
];

// Dark gray, a step lighter than a typical terminal background, so the input reads as its own area.
// The textarea sets its own background (and a different one when focused), so it gets the same color.
export const INPUT_BG = '#202020';

// The text grows up to a third of the terminal height, but always gets at least 6 rows to grow into.
const MIN_MAX_ROWS = 6;
const MAX_HEIGHT_RATIO = 1 / 3;

// Half-height characters: the bar and the background both end in the middle of the lip's row.
const lipBarChars = { ...EmptyBorder, vertical: '╹' };
const lipFillChars = { ...EmptyBorder, horizontal: '▀' };

// Whitespace-only input is not a prompt; submit the trimmed text.
const promptSchema = z.string().trim().min(1);

type PromptInputProps = {
  // Shown inside the input, under the text.
  mode: Mode;
  // The running reply uses another mode.
  modePending?: boolean;
  placeholder?: string;
  // Return false to keep the input (e.g. so the user can fix a typo).
  onSubmit?: (value: string) => boolean | void;
};

// Closes the input with half a row of padding, which paddingBottom can't do (it only takes whole rows).
function PromptInputLip({ color }: { color: string }) {
  return (
    <box height={1} border={['left']} borderColor={color} customBorderChars={lipBarChars}>
      <box height={1} border={['bottom']} borderColor={INPUT_BG} customBorderChars={lipFillChars} />
    </box>
  );
}

// Width comes from the parent; flexShrink={0} keeps a growing sibling (e.g. a scrollbox) from squashing it.
export function PromptInput({
  mode,
  modePending,
  onSubmit,
  placeholder = 'Ask anything...',
}: PromptInputProps) {
  const textareaRef = useRef<TextareaRenderable>(null);
  const { height } = useTerminalDimensions();
  const maxHeight = Math.max(MIN_MAX_ROWS, Math.floor(height * MAX_HEIGHT_RATIO));
  const accent = modeColors[mode];

  function handleSubmit() {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const parsed = promptSchema.safeParse(textarea.plainText);
    if (!parsed.success) return;

    if (onSubmit?.(parsed.data) === false) return;
    textarea.clear();
  }

  return (
    <box width='100%' flexShrink={0}>
      {/* The left bar takes the mode's color. */}
      <box border={['left']} borderColor={accent} customBorderChars={SplitBorder.customBorderChars}>
        <box backgroundColor={INPUT_BG} paddingX={2} paddingTop={1} gap={1}>
          <textarea
            ref={textareaRef}
            focused
            backgroundColor={INPUT_BG}
            focusedBackgroundColor={INPUT_BG}
            placeholder={placeholder}
            keyBindings={keyBindings}
            onSubmit={handleSubmit}
            minHeight={1}
            maxHeight={maxHeight}
            wrapMode='word'
          />
          <ModeIndicator mode={mode} />
        </box>
      </box>
      <PromptInputLip color={accent} />
      <ModeHint pending={modePending} />
    </box>
  );
}

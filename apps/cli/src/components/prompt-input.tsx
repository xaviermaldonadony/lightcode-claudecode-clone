import { TextAttributes, type KeyBinding, type TextareaRenderable } from '@opentui/core';
import { useRef } from 'react';
import { z } from 'zod';

// Enter submits; Shift+Enter, Alt+Enter or Ctrl+J insert a newline.
// Shift+Enter is only detected by terminals with the Kitty keyboard protocol.
const keyBindings: KeyBinding[] = [
  { name: 'return', action: 'submit' },
  { name: 'return', shift: true, action: 'newline' },
  { name: 'return', meta: true, action: 'newline' },
];

// Dark gray, a step lighter than a typical terminal background, so the input reads as its own area.
// The textarea sets its own background (and a different one when focused), so it gets the same color.
const INPUT_BG = '#262626';

// Whitespace-only input is not a prompt; submit the trimmed text.
const promptSchema = z.string().trim().min(1);

type PromptInputProps = {
  placeholder?: string;
  // Return false to keep the input (e.g. so the user can fix a typo).
  onSubmit?: (value: string) => boolean | void;
};

// Width comes from the parent; flexShrink={0} keeps a growing sibling (e.g. a scrollbox) from squashing it.
export function PromptInput({ onSubmit, placeholder = 'Ask anything...' }: PromptInputProps) {
  const textareaRef = useRef<TextareaRenderable>(null);

  function handleSubmit() {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const parsed = promptSchema.safeParse(textarea.plainText);
    if (!parsed.success) return;

    if (onSubmit?.(parsed.data) === false) return;
    textarea.clear();
  }

  return (
    <box flexDirection='row' width='100%' flexShrink={0} backgroundColor={INPUT_BG} paddingX={1} paddingY={1}>
      <text attributes={TextAttributes.DIM}>› </text>
      <textarea
        ref={textareaRef}
        focused
        flexGrow={1}
        backgroundColor={INPUT_BG}
        focusedBackgroundColor={INPUT_BG}
        placeholder={placeholder}
        keyBindings={keyBindings}
        onSubmit={handleSubmit}
        minHeight={1}
        maxHeight={6}
        wrapMode='word'
      />
    </box>
  );
}

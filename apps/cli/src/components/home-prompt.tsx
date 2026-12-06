import type { KeyBinding, TextareaRenderable } from '@opentui/core';
import { useRef } from 'react';

// Enter submits; Shift+Enter, Alt+Enter or Ctrl+J insert a newline.
// Shift+Enter is only detected by terminals with the Kitty keyboard protocol.
const keyBindings: KeyBinding[] = [
  { name: 'return', action: 'submit' },
  { name: 'return', shift: true, action: 'newline' },
  { name: 'return', meta: true, action: 'newline' },
];

type HomePromptProps = {
  // Return false to keep the input (e.g. so the user can fix a typo).
  onSubmit?: (value: string) => boolean | void;
};

export function HomePrompt({ onSubmit }: HomePromptProps) {
  const textareaRef = useRef<TextareaRenderable>(null);

  function handleSubmit() {
    const textarea = textareaRef.current;
    const value = textarea?.plainText.trim();
    if (!textarea || !value) return;

    if (onSubmit?.(value) === false) return;
    textarea.clear();
  }

  return (
    <box border borderStyle='rounded' paddingX={1} width='100%' maxWidth={72}>
      <textarea
        ref={textareaRef}
        focused
        placeholder='Ask anything...'
        keyBindings={keyBindings}
        onSubmit={handleSubmit}
        minHeight={1}
        maxHeight={6}
        wrapMode='word'
      />
    </box>
  );
}

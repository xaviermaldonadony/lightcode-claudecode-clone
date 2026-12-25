import { defaultMode, nextMode, type Mode } from '@lightcode/ai';
import { useKeyboard } from '@opentui/react';
import { useState } from 'react';

type UseModeOptions = {
  // Read only on mount.
  initial?: Mode;
  // false ignores Shift+Tab.
  enabled?: boolean;
};

// The mode for the next prompt; Shift+Tab goes to the next one. The focused textarea ignores it, so the text stays as typed.
export function useMode({ initial = defaultMode, enabled = true }: UseModeOptions = {}): Mode {
  const [mode, setMode] = useState(initial);
  useKeyboard((key) => {
    if (enabled && key.name === 'tab' && key.shift && !key.ctrl && !key.meta) setMode(nextMode);
  });
  return mode;
}

import { model, modes, type Mode } from '@lightcode/ai';
import { TextAttributes } from '@opentui/core';

// Every mode needs a color; a missing one is a type error.
export const modeColors: Record<Mode, string> = {
  build: '#5c9cf5',
  plan: '#BE906C',
};

// Inside the prompt input, under the text: the mode of the next message, then the model and its provider.
export function ModeIndicator({ mode }: { mode: Mode }) {
  // The shared label is upper case for the model's prompts; here it reads lighter as "Build".
  const { label } = modes[mode];
  return (
    <text>
      <span fg={modeColors[mode]}>{label.charAt(0) + label.slice(1).toLowerCase()}</span>
      <span fg='#808080'> · </span>
      <span fg='#ffffff'>{model.name}</span>
      <span fg='#808080'> {model.provider}</span>
    </text>
  );
}

type ModeHintProps = {
  // A reply is still running in another mode, so the shown one starts with the next message.
  pending?: boolean;
};

// The line under the prompt input.
export function ModeHint({ pending = false }: ModeHintProps) {
  return (
    <box flexDirection='row' justifyContent='flex-end' flexShrink={0}>
      {pending ? (
        <text attributes={TextAttributes.DIM}>mode applies to your next message</text>
      ) : (
        <text>
          <span fg='#ffffff'>shift+tab</span>
          <span fg='#393939'> mode</span>
        </text>
      )}
    </box>
  );
}

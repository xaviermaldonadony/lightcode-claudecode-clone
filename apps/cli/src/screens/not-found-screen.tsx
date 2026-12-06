import { TextAttributes } from '@opentui/core';

export function NotFoundScreen() {
  return (
    <box alignItems='center' justifyContent='center' flexGrow={1}>
      <text fg='red' attributes={TextAttributes.BOLD}>
        Screen not found
      </text>
      <text attributes={TextAttributes.DIM}>Press Esc to go home</text>
    </box>
  );
}

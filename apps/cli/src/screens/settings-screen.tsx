import { TextAttributes } from '@opentui/core';

export function SettingsScreen() {
  return (
    <box flexDirection='column' flexGrow={1} padding={1}>
      <text fg='cyan' attributes={TextAttributes.BOLD} marginBottom={1}>
        Settings
      </text>
      <text>Theme: Dark</text>
      <text>Model: Default</text>
      <text attributes={TextAttributes.DIM} marginTop={1}>
        (Placeholder)
      </text>
    </box>
  );
}

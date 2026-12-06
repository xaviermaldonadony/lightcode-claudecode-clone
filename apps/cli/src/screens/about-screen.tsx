import { TextAttributes } from '@opentui/core';

export function AboutScreen() {
  return (
    <box flexDirection='column' flexGrow={1} padding={1}>
      <text fg='cyan' attributes={TextAttributes.BOLD} marginBottom={1}>
        About
      </text>
      <text>LightCode is a terminal coding assistant built with OpenTUI and React Router.</text>
    </box>
  );
}

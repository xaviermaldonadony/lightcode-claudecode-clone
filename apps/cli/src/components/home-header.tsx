import { TextAttributes } from '@opentui/core';

export function HomeHeader() {
  return (
    <box justifyContent='center' alignItems='flex-end'>
      <ascii-font font='tiny' text='LightCode' />
      <text attributes={TextAttributes.DIM}>What will you build?</text>
    </box>
  );
}

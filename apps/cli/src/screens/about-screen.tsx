import { TextAttributes } from '@opentui/core';
import { useEffect, useState } from 'react';
import { getHealth } from '../lib/client';

export function AboutScreen() {
  const [health, setHealth] = useState('checking...');

  useEffect(() => {
    getHealth()
      .then((data) => setHealth(`${data.status} (date: ${data.timestamp})`))
      .catch(() => setHealth('unreachable'));
  }, []);

  return (
    <box flexDirection='column' flexGrow={1} padding={1}>
      <text fg='cyan' attributes={TextAttributes.BOLD} marginBottom={1}>
        About
      </text>
      <text>
        LightCode is a terminal coding assistant built with OpenTUI and React
        Router.
      </text>
      <text attributes={TextAttributes.DIM}>Server: {health}</text>
    </box>
  );
}

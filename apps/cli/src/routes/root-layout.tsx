import { TextAttributes } from '@opentui/core';
import { useKeyboard } from '@opentui/react';
import { Outlet, useLocation, useNavigate } from 'react-router';
import { paths } from './paths';

// App shell for every route. Global chrome and shortcuts go here.
// Text inputs hold focus, so shortcuts must use Esc or modifier keys (e.g. ctrl+…).
export function RootLayout() {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  useKeyboard((key) => {
    if (key.name === 'escape' && pathname !== paths.home) navigate(paths.home);
  });

  return (
    <box flexDirection='column' flexGrow={1}>
      <Outlet />
      <box paddingX={1}>
        <text attributes={TextAttributes.DIM}>Esc home · /settings · /about · Ctrl+C quit</text>
      </box>
    </box>
  );
}

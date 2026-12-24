import { expect, test } from 'bun:test';
import { toolDefinitions } from '../tools/registry';
import { buildInstructions } from './system-prompt';

test('the prompt names exactly the tools that need approval', () => {
  const line = buildInstructions({ cwd: '/w', platform: 'darwin' })
    .split('\n')
    .find((text) => text.includes("need the user's approval"));
  const named = Object.keys(toolDefinitions).filter((name) => line?.includes(name));
  const asking = Object.entries(toolDefinitions).flatMap(([name, { approval }]) => (approval === 'ask' ? [name] : []));
  expect(asking.length).toBeGreaterThan(0);
  expect(named).toEqual(asking);
});

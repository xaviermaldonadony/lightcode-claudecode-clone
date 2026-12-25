import { expect, test } from 'bun:test';
import { defaultMode, isMode, modeNames, modes, nextMode, type Mode } from './modes';
import { toolDefinitions } from './tools/registry';

test('nextMode visits every mode, then starts over', () => {
  const visited: Mode[] = [];
  let mode = defaultMode;
  do {
    visited.push(mode);
    mode = nextMode(mode);
  } while (mode !== defaultMode && visited.length <= modeNames.length);
  expect(visited.toSorted()).toEqual(modeNames.toSorted());
});

test('build has every tool', () => {
  expect(modes.build.tools.toSorted() as string[]).toEqual(Object.keys(toolDefinitions).toSorted());
});

// Spelled out on purpose: giving PLAN another tool should be a decision, not a side effect.
test('plan has only the read-only tools', () => {
  expect(modes.plan.tools.toSorted()).toEqual(['glob', 'grep', 'list_dir', 'read_file']);
});

test('isMode accepts defined modes only', () => {
  expect(isMode('plan')).toBe(true);
  expect(isMode('toString')).toBe(false);
});

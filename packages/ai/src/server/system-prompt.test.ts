import { describe, expect, test } from 'bun:test';
import { isToolInMode, modeNames, modes } from '../modes';
import { isToolName, toolDefinitions } from '../tools/registry';
import { buildInstructions } from './system-prompt';

const toolNames = Object.keys(toolDefinitions).filter(isToolName);

describe.each(modeNames)('the %s prompt', (mode) => {
  const prompt = buildInstructions({ mode, environment: { cwd: '/w', platform: 'darwin' } });

  test('names the mode', () => {
    expect(prompt).toContain(`Mode: ${modes[mode].label}`);
  });

  test('names no tool the mode lacks', () => {
    const named = toolNames.filter((name) => new RegExp(`\\b${name}\\b`).test(prompt));
    expect(named.filter((name) => !isToolInMode(mode, name))).toEqual([]);
  });

  test('names exactly the tools that need approval', () => {
    const line = prompt.split('\n').find((text) => text.includes("need the user's approval"));
    const named = toolNames.filter((name) => line?.includes(name));
    const asking = toolNames.filter((name) => isToolInMode(mode, name) && toolDefinitions[name].approval === 'ask');
    expect(named).toEqual(asking);
    expect(line === undefined).toBe(asking.length === 0);
  });
});

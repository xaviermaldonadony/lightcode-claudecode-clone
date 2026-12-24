import { describe, expect, test } from 'bun:test';
import { z } from 'zod';
import { getExecutor } from './executors';
import { isToolName, toolDefinitions, type ToolName } from './registry';

describe('toolDefinitions', () => {
  // Also catches an executor registered under another tool's name, which type checks allow.
  test('each has the executor of the same name', () => {
    for (const name of Object.keys(toolDefinitions)) expect(getExecutor(name)?.name, name).toBe(name as ToolName);
  });

  test('each has a description and an object input schema', () => {
    for (const [name, definition] of Object.entries(toolDefinitions)) {
      expect(definition.description.length, name).toBeGreaterThan(0);
      expect(z.toJSONSchema(definition.inputSchema).type, name).toBe('object');
    }
  });
});

describe('isToolName', () => {
  test('accepts defined tools only', () => {
    expect(isToolName('read_file')).toBe(true);
    expect(isToolName('constructor')).toBe(false);
    expect(isToolName('toString')).toBe(false);
    expect(isToolName('rm_rf')).toBe(false);
  });
});

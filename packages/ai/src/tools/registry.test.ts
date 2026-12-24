import { describe, expect, test } from 'bun:test';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { isToolName, toolDefinitions } from './registry';

describe('toolDefinitions', () => {
  // Type checks can't see a tool folder that nothing imports, so a forgotten one is caught here.
  const folders = readdirSync(import.meta.dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name !== 'lib')
    .map((entry) => entry.name);

  test.each(folders)('%s/ is a complete, registered tool', async (folder) => {
    expect(existsSync(join(import.meta.dir, folder, 'execute.ts')), 'has an execute.ts').toBe(true);
    const exported: unknown[] = Object.values(await import(`./${folder}/definition`));
    const registered = Object.values(toolDefinitions).some((definition) => exported.includes(definition));
    expect(registered, 'is listed in registry.ts').toBe(true);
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

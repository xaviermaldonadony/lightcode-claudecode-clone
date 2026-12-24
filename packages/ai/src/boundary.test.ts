import { describe, expect, test } from 'bun:test';
import { dirname, join, relative } from 'node:path';

// Executors read files and run shell commands. They must only ever run on the user's machine, so the
// hosted server must never load them, directly or through another module.
const repoRoot = join(import.meta.dir, '../../..');

// Every project file loaded at runtime from `entry`, following relative and @lightcode/* imports.
// scanImports drops type-only imports, which are fine across the boundary.
async function reachable(entry: string): Promise<string[]> {
  const seen = new Set<string>();
  const queue = [join(repoRoot, entry)];
  for (let file = queue.pop(); file; file = queue.pop()) {
    if (seen.has(file)) continue;
    seen.add(file);
    if (!/\.tsx?$/.test(file)) continue;
    const transpiler = new Bun.Transpiler({ loader: file.endsWith('x') ? 'tsx' : 'ts' });
    for (const { path } of transpiler.scanImports(await Bun.file(file).text())) {
      if (path.startsWith('.') || path.startsWith('@lightcode/')) queue.push(Bun.resolveSync(path, dirname(file)));
    }
  }
  return [...seen].map((file) => relative(repoRoot, file));
}

const machineCode = /^packages\/ai\/src\/(client\/|tools\/(executors|define-executor|lib\/|[^/]+\/execute))/;
const serverCode = /^packages\/ai\/src\/server\//;

describe('package boundaries', () => {
  test.each(['apps/server/src/index.ts', 'packages/ai/src/index.ts', 'packages/ai/src/server/index.ts'])(
    '%s never loads code that runs on the user machine',
    async (entry) => {
      const files = await reachable(entry);
      // Proves the walk follows imports, so an empty result below means something.
      expect(files).toContain('packages/ai/src/tools/registry.ts');
      expect(files.filter((file) => machineCode.test(file))).toEqual([]);
    },
  );

  test('the CLI never loads the server agent', async () => {
    const files = await reachable('apps/cli/src/index.tsx');
    expect(files.filter((file) => machineCode.test(file))).toContain('packages/ai/src/tools/bash/execute.ts');
    expect(files.filter((file) => serverCode.test(file))).toEqual([]);
  });
});

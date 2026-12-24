import { Glob } from 'bun';
import { join } from 'node:path';
import type { Workspace } from './workspace';

const ignoredDirectories = new Set(['.git', 'node_modules']);

export function isIgnored(relativePath: string): boolean {
  return relativePath.split(/[\\/]/).some((part) => ignoredDirectories.has(part));
}

// Patterns are matched under a directory the guardrail already approved, so they must not climb out of it.
export function assertSafePattern(pattern: string): void {
  if (pattern.startsWith('/') || pattern.split(/[\\/]/).includes('..')) {
    throw new Error(`Glob pattern must stay inside the search directory: ${pattern}`);
  }
}

// Files under `directory` matching `pattern`, as absolute paths. Skips .git and node_modules.
// Bun's scan doesn't follow symlinks; each hit also goes back through the guardrail.
export async function scanFiles(ws: Workspace, directory: string, pattern: string): Promise<string[]> {
  assertSafePattern(pattern);
  const files: string[] = [];
  for await (const match of new Glob(pattern).scan({ cwd: directory, onlyFiles: true })) {
    if (isIgnored(match)) continue;
    try {
      files.push(ws.resolve(join(directory, match)));
    } catch {
      // resolves outside the workspace: skip it
    }
  }
  return files;
}

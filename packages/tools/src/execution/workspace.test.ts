import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createWorkspace, type Workspace } from './workspace';

let base: string;
let outside: string;
let ws: Workspace;

beforeAll(() => {
  base = realpathSync(mkdtempSync(join(tmpdir(), 'lightcode-ws-')));
  const rootDir = join(base, 'root');
  outside = join(base, 'rootevil'); // shares the root's name as a prefix
  mkdirSync(join(rootDir, 'src'), { recursive: true });
  mkdirSync(outside);
  writeFileSync(join(rootDir, 'src', 'a.ts'), 'a');
  writeFileSync(join(outside, 'secret.txt'), 'secret');
  symlinkSync(outside, join(rootDir, 'link'));
  ws = createWorkspace(rootDir);
});

afterAll(() => rmSync(base, { recursive: true, force: true }));

describe('workspace.resolve', () => {
  test('allows relative and absolute paths inside the root', () => {
    expect(ws.resolve('src/a.ts')).toBe(join(ws.root, 'src', 'a.ts'));
    expect(ws.resolve(join(ws.root, 'src'))).toBe(join(ws.root, 'src'));
    expect(ws.resolve('.')).toBe(ws.root);
  });

  test('allows a new file in a directory that does not exist yet', () => {
    expect(ws.resolve('new/deep/file.ts')).toBe(join(ws.root, 'new', 'deep', 'file.ts'));
  });

  test('rejects .. escapes', () => {
    expect(() => ws.resolve('../rootevil/secret.txt')).toThrow('outside the workspace');
    expect(() => ws.resolve('src/../../x')).toThrow('outside the workspace');
  });

  test('rejects absolute paths outside the root', () => {
    expect(() => ws.resolve('/etc/hosts')).toThrow('outside the workspace');
  });

  test('rejects a sibling directory that shares the root name as a prefix', () => {
    expect(() => ws.resolve(join(outside, 'secret.txt'))).toThrow('outside the workspace');
  });

  test('rejects a symlink that points outside, including for new files under it', () => {
    expect(() => ws.resolve('link/secret.txt')).toThrow('outside the workspace');
    expect(() => ws.resolve('link/new.txt')).toThrow('outside the workspace');
  });
});

describe('workspace.display', () => {
  test('shows root-relative paths', () => {
    expect(ws.display(join(ws.root, 'src', 'a.ts'))).toBe(join('src', 'a.ts'));
    expect(ws.display(ws.root)).toBe('.');
  });
});

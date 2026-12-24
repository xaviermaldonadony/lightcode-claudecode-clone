import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getExecutor } from './executors';
import { createWorkspace, type Workspace } from './lib/workspace';

let base: string;
let ws: Workspace;

async function run(name: string, input: unknown) {
  const executor = getExecutor(name);
  if (!executor) throw new Error(`no executor ${name}`);
  return executor.run(input, { ws, signal: new AbortController().signal });
}

beforeAll(() => {
  base = realpathSync(mkdtempSync(join(tmpdir(), 'lightcode-tools-')));
  const root = join(base, 'root');
  mkdirSync(join(root, 'src'), { recursive: true });
  mkdirSync(join(root, 'node_modules', 'x'), { recursive: true });
  mkdirSync(join(base, 'outside'));
  writeFileSync(join(root, 'src', 'a.ts'), 'one\ntwo\nthree\nthree\n');
  writeFileSync(join(root, 'node_modules', 'x', 'i.ts'), 'two');
  writeFileSync(join(base, 'outside', 'secret.txt'), 'two');
  symlinkSync(join(base, 'outside'), join(root, 'link'));
  ws = createWorkspace(root);
});

afterAll(() => rmSync(base, { recursive: true, force: true }));

describe('tools', () => {
  test('every defined tool has an executor and unknown names do not', () => {
    expect(getExecutor('read_file')).toBeDefined();
    expect(getExecutor('rm_rf')).toBeUndefined();
    expect(getExecutor('constructor')).toBeUndefined();
  });

  test('read_file numbers lines and pages', async () => {
    expect(await run('read_file', { path: 'src/a.ts', offset: 2, limit: 1 })).toContain('2\ttwo');
  });

  test('file tools refuse paths outside the workspace', async () => {
    await expect(run('read_file', { path: '../outside/secret.txt' })).rejects.toThrow('outside the workspace');
    await expect(run('read_file', { path: '/etc/hosts' })).rejects.toThrow('outside the workspace');
    await expect(run('read_file', { path: 'link/secret.txt' })).rejects.toThrow('outside the workspace');
    await expect(run('write_file', { path: '../outside/new.txt', content: 'x' })).rejects.toThrow('outside the workspace');
    await expect(run('list_dir', { path: '..' })).rejects.toThrow('outside the workspace');
    await expect(run('grep', { pattern: 'two', path: '/' })).rejects.toThrow('outside the workspace');
    await expect(run('glob', { pattern: '../outside/*' })).rejects.toThrow('inside the search directory');
  });

  test('grep and glob skip node_modules and symlinked directories', async () => {
    expect(await run('grep', { pattern: 'two' })).toBe('src/a.ts:2:two');
    expect(await run('glob', { pattern: '**/*.ts' })).toBe('src/a.ts');
  });

  test('write_file creates parent directories', async () => {
    await run('write_file', { path: 'new/dir/f.txt', content: 'hi' });
    expect(readFileSync(join(ws.root, 'new', 'dir', 'f.txt'), 'utf8')).toBe('hi');
  });

  test('edit_file needs a unique match unless replace_all', async () => {
    await expect(run('edit_file', { path: 'src/a.ts', old_string: 'three', new_string: '3' })).rejects.toThrow('2 places');
    await expect(run('edit_file', { path: 'src/a.ts', old_string: 'nope', new_string: '3' })).rejects.toThrow('not found');
    await run('edit_file', { path: 'src/a.ts', old_string: 'three', new_string: '$&3', replace_all: true });
    expect(readFileSync(join(ws.root, 'src', 'a.ts'), 'utf8')).toBe('one\ntwo\n$&3\n$&3\n');
  });

  test('bash runs in the workspace root with a minimal env', async () => {
    process.env.SECRET_TEST_KEY = 'leak';
    expect(await run('bash', { command: 'pwd; echo "[$SECRET_TEST_KEY]"' })).toMatchObject({
      exitCode: 0,
      stdout: `${ws.root}\n[]\n`,
    });
  });

  test('bash stops when aborted', async () => {
    const controller = new AbortController();
    const executor = getExecutor('bash');
    const pending = executor?.run({ command: 'sleep 5' }, { ws, signal: controller.signal });
    setTimeout(() => controller.abort(), 100);
    await expect(pending).rejects.toBeDefined();
  });

  // `sleep` runs as a child of bash here, and holds the output pipe open if only bash is killed.
  test('bash stops its child processes when aborted', async () => {
    const controller = new AbortController();
    const started = Date.now();
    const pending = getExecutor('bash')?.run({ command: 'sleep 4; echo done' }, { ws, signal: controller.signal });
    setTimeout(() => controller.abort(), 100);
    await expect(pending).rejects.toBeDefined();
    expect(Date.now() - started).toBeLessThan(2000);
  });

  test('write_file refuses a symlink to a missing file outside the workspace', async () => {
    const target = join(base, 'outside', 'missing.txt');
    symlinkSync(target, join(ws.root, 'dangling.txt'));
    await expect(run('write_file', { path: 'dangling.txt', content: 'x' })).rejects.toThrow('symlink');
    expect(existsSync(target)).toBe(false);
  });

  test('invalid input rejects instead of throwing synchronously', async () => {
    // Not through run(): being async, it would hide a synchronous throw.
    const result = getExecutor('read_file')?.run({ path: 5 }, { ws, signal: new AbortController().signal });
    await expect(result).rejects.toThrow();
  });
});

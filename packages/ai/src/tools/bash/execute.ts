import { BASH_TIMEOUT_MS, truncate } from '../lib/limits';
import { defineExecutor } from '../define-executor';

// Not sandboxed: a shell can reach anything the user can. The approval prompt is the control.
// It runs in the workspace root with a minimal environment, so API keys in the CLI's env aren't passed on.
export const bash = defineExecutor('bash', {
  approval: 'ask',
  summary: ({ command }) => command,
  async execute({ command }, { ws, signal }) {
    const timeout = AbortSignal.timeout(BASH_TIMEOUT_MS);
    const proc = Bun.spawn(['bash', '-c', command], {
      cwd: ws.root,
      env: { PATH: process.env.PATH, HOME: process.env.HOME, LANG: process.env.LANG },
      stdin: 'ignore',
      stdout: 'pipe',
      stderr: 'pipe',
      signal: AbortSignal.any([signal, timeout]),
    });
    const [stdout, stderr, exitCode] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited,
    ]);
    signal.throwIfAborted();
    return {
      exitCode,
      ...(timeout.aborted ? { timedOut: `Killed after ${BASH_TIMEOUT_MS / 1000}s.` } : {}),
      stdout: truncate(stdout),
      stderr: truncate(stderr),
    };
  },
});

import { defineExecutor } from '../define-executor';
import { truncate } from '../lib/limits';
import { BASH_TIMEOUT_SECONDS, bash as definition } from './definition';

// Not sandboxed: a shell can reach anything the user can. The approval prompt is the control.
// It runs in the workspace root with a minimal environment, so API keys in the CLI's env aren't passed on.
export const bash = defineExecutor(definition, {
  summary: ({ command }) => command,
  async execute({ command }, { ws, signal }) {
    signal.throwIfAborted();
    const timeout = AbortSignal.timeout(BASH_TIMEOUT_SECONDS * 1000);
    const stop = AbortSignal.any([signal, timeout]);
    const proc = Bun.spawn(['bash', '-c', command], {
      cwd: ws.root,
      env: { PATH: process.env.PATH, HOME: process.env.HOME, LANG: process.env.LANG },
      stdin: 'ignore',
      stdout: 'pipe',
      stderr: 'pipe',
      // Its own process group, so killing it also stops the processes the command started. Otherwise
      // they keep running and hold the output pipes open, and the reads below never finish.
      detached: true,
    });
    const killGroup = () => {
      try {
        process.kill(-proc.pid, 'SIGKILL');
      } catch {
        // The whole group has already exited.
      }
    };
    stop.addEventListener('abort', killGroup, { once: true });
    const [stdout, stderr, exitCode] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited,
    ]).finally(() => stop.removeEventListener('abort', killGroup));
    signal.throwIfAborted();
    return {
      exitCode,
      ...(timeout.aborted ? { timedOut: `Killed after ${BASH_TIMEOUT_SECONDS}s.` } : {}),
      stdout: truncate(stdout),
      stderr: truncate(stderr),
    };
  },
});

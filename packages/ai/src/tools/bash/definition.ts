import { z } from 'zod';
import { defineTool } from '../define-tool';

// Here rather than in lib/limits.ts because the server needs it too, for the description and the prompt.
export const BASH_TIMEOUT_SECONDS = 30;

export const bash = defineTool({
  name: 'bash',
  description:
    `Run a shell command in the workspace root and return its exit code, stdout and stderr. The user must approve every command. Commands time out after ${BASH_TIMEOUT_SECONDS} seconds.`,
  approval: 'ask',
  inputSchema: z.object({
    command: z.string().min(1).describe('The command to run with bash -c.'),
    description: z.string().optional().describe('A short sentence on what the command does.'),
  }),
});

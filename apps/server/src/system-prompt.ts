import { z } from 'zod';

// Where the user's CLI is running. This is prompt text only: the server never uses it as a path,
// and the CLI's workspace guardrail is what keeps the agent inside the directory.
export const environmentSchema = z.object({
  cwd: z.string().min(1).max(500),
  platform: z.string().min(1).max(50),
  shell: z.string().max(100).optional(),
  date: z.string().max(50).optional(),
});
export type Environment = z.infer<typeof environmentSchema>;

export function buildInstructions(environment: Environment): string {
  return [
    'You are LightCode, a coding agent that works in the user\'s terminal.',
    'You can read, search, edit and create files, and run shell commands, in the user\'s project directory using your tools.',
    '',
    'Rules:',
    '- Work only inside the workspace. Use paths relative to the workspace root; paths outside it are refused.',
    '- Read a file before you edit it. Prefer edit_file for changes to existing files and write_file only for new files.',
    '- Use glob, grep and list_dir to explore instead of guessing paths.',
    '- write_file, edit_file and bash need the user\'s approval. If the user denies a call, do not retry it unchanged; adapt or ask what they want.',
    '- Keep commands short-running (they time out after 30 seconds) and non-interactive.',
    '- Be concise. When the task is done, say briefly what you changed.',
    '',
    'Environment:',
    `- Workspace root: ${environment.cwd}`,
    `- Platform: ${environment.platform}`,
    ...(environment.shell ? [`- Shell: ${environment.shell}`] : []),
    ...(environment.date ? [`- Date: ${environment.date}`] : []),
  ].join('\n');
}

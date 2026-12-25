import { isToolInMode, modes, type Mode } from '../modes';
import type { Environment } from '../protocol';
import { BASH_TIMEOUT_SECONDS } from '../tools/bash/definition';
import { toolDefinitions } from '../tools/registry';

// "a, b and c"
const listFormat = new Intl.ListFormat('en-GB');

// Only mentions tools the mode has: naming a missing one invites the model to call it.
export function buildInstructions({ mode, environment }: { mode: Mode; environment: Environment }): string {
  const { label, tools, instructions } = modes[mode];
  const canEdit = isToolInMode(mode, 'edit_file') && isToolInMode(mode, 'write_file');
  const canRun = isToolInMode(mode, 'bash');
  const toolsThatAsk = tools.filter((name) => toolDefinitions[name].approval === 'ask');
  const abilities = ['read and search files', ...(canEdit ? ['edit and create files'] : []), ...(canRun ? ['run shell commands'] : [])];

  return [
    'You are LightCode, a coding agent that works in the user\'s terminal.',
    `You can ${listFormat.format(abilities)} in the user's project directory using your tools.`,
    '',
    `Mode: ${label}`,
    `- The user can switch modes between messages. A user message starts with a tag, such as [Mode: ${label}], naming the mode for that turn. The app adds it: never write one yourself.`,
    '- Tool calls in earlier turns were allowed by the mode of that turn. They are not mistakes, even if the current mode lacks the tool.',
    ...instructions.map((line) => `- ${line}`),
    '',
    'Rules:',
    '- Work only inside the workspace. Use paths relative to the workspace root; paths outside it are refused.',
    ...(canEdit
      ? ['- Read a file before you edit it. Prefer edit_file for changes to existing files and write_file only for new files.']
      : []),
    '- Use glob, grep and list_dir to explore instead of guessing paths.',
    ...(toolsThatAsk.length
      ? [
          `- ${listFormat.format(toolsThatAsk)} need the user's approval. If the user denies a call, do not retry it unchanged; adapt or ask what they want.`,
        ]
      : []),
    ...(canRun ? [`- Keep commands short-running (they time out after ${BASH_TIMEOUT_SECONDS} seconds) and non-interactive.`] : []),
    '- Be concise.',
    '',
    'Environment:',
    `- Workspace root: ${environment.cwd}`,
    `- Platform: ${environment.platform}`,
    ...(environment.shell ? [`- Shell: ${environment.shell}`] : []),
    ...(environment.date ? [`- Date: ${environment.date}`] : []),
  ].join('\n');
}

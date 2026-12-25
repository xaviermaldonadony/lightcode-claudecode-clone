import { isToolName, toolDefinitions, type ToolName } from './tools/registry';

type ModeDefinition = {
  // Shown in the CLI and named in the system prompt.
  label: string;
  // The only tools the model gets, so a new tool is in no restricted mode until it is listed here.
  tools: readonly ToolName[];
  // Rules added to the system prompt.
  instructions: readonly string[];
};

// The one place that lists the modes. The order is the order Shift+Tab goes through them.
// To add a mode: an entry here and a color in the CLI's mode-indicator.tsx.
export const modes = {
  build: {
    label: 'BUILD',
    tools: Object.keys(toolDefinitions).filter(isToolName),
    instructions: ['Carry out what the user asks. When the task is done, say briefly what you changed.'],
  },
  // Read-only. No bash: a command can't be checked for being read-only.
  plan: {
    label: 'PLAN',
    tools: ['read_file', 'list_dir', 'glob', 'grep'],
    instructions: [
      'This mode is read-only: you cannot change files or run commands. Never claim that you did.',
      'When the user asks for a change, explore the code first, then reply with a concrete plan: the files to change, the steps, and how to verify the result.',
      'Ask the user when a requirement is unclear.',
      'To have a plan carried out, the user presses Shift+Tab to switch to BUILD mode. Say so when a plan is ready.',
    ],
  },
} satisfies Record<string, ModeDefinition>;

export type Mode = keyof typeof modes;

export function isMode(name: string): name is Mode {
  return Object.hasOwn(modes, name);
}

export const modeNames = Object.keys(modes).filter(isMode);

export const defaultMode: Mode = 'build';

// The mode after this one, going back to the first after the last.
export function nextMode(mode: Mode): Mode {
  return modeNames[(modeNames.indexOf(mode) + 1) % modeNames.length] ?? defaultMode;
}

export function isToolInMode(mode: Mode, name: ToolName): boolean {
  const { tools }: ModeDefinition = modes[mode];
  return tools.includes(name);
}

import { z } from 'zod';
import { defineTool } from '../define-tool';

export const editFile = defineTool({
  name: 'edit_file',
  description:
    'Replace text in an existing file. old_string must match exactly once, unless replace_all is true. Read the file first.',
  approval: 'ask',
  inputSchema: z.object({
    path: z.string().min(1).describe('File path, relative to the workspace root.'),
    old_string: z.string().min(1).describe('The exact text to replace.'),
    new_string: z.string().describe('The replacement text.'),
    replace_all: z.boolean().optional().describe('Replace every occurrence instead of requiring a single match.'),
  }),
});

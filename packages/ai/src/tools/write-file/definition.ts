import { z } from 'zod';
import { defineTool } from '../define-tool';

export const writeFile = defineTool({
  name: 'write_file',
  description:
    'Create a file, or overwrite it completely, with the given content. Creates parent directories. Prefer edit_file for changes to existing files.',
  approval: 'ask',
  inputSchema: z.object({
    path: z.string().min(1).describe('File path, relative to the workspace root.'),
    content: z.string().describe('The full file content.'),
  }),
});

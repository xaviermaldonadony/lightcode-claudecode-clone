import { z } from 'zod';
import { defineTool } from '../define-tool';

export const readFile = defineTool({
  name: 'read_file',
  description:
    'Read a text file in the workspace. Returns numbered lines. Use offset and limit to page through large files.',
  approval: 'auto',
  inputSchema: z.object({
    path: z.string().min(1).describe('File path, relative to the workspace root.'),
    offset: z.number().int().min(1).optional().describe('1-based line to start from.'),
    limit: z.number().int().min(1).optional().describe('Maximum number of lines to return.'),
  }),
});

import { z } from 'zod';
import { defineTool } from '../define-tool';

export const listDir = defineTool({
  name: 'list_dir',
  description: 'List the entries of a directory in the workspace. Directories end with a slash.',
  approval: 'auto',
  inputSchema: z.object({
    path: z.string().optional().describe('Directory path, relative to the workspace root. Defaults to the root.'),
  }),
});

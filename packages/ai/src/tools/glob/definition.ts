import { z } from 'zod';
import { defineTool } from '../define-tool';

export const glob = defineTool({
  name: 'glob',
  description: "Find files by glob pattern (for example 'src/**/*.ts'). Returns matching paths, newest first.",
  approval: 'auto',
  inputSchema: z.object({
    pattern: z.string().min(1).describe('Glob pattern, relative to the search directory.'),
    path: z.string().optional().describe('Directory to search in. Defaults to the workspace root.'),
  }),
});

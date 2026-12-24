import { z } from 'zod';
import { defineTool } from '../define-tool';

export const grep = defineTool({
  name: 'grep',
  description: "Search file contents with a regular expression. Returns 'path:line:text' matches.",
  approval: 'auto',
  inputSchema: z.object({
    pattern: z.string().min(1).describe('JavaScript regular expression.'),
    path: z.string().optional().describe('Directory to search in. Defaults to the workspace root.'),
    glob: z.string().optional().describe("Only search files matching this glob, for example '*.ts'."),
  }),
});

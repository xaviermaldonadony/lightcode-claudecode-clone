import type { z } from 'zod';

// 'auto' runs at once; 'ask' waits for the user's approval in the CLI.
export type Approval = 'auto' | 'ask';

export type ToolDefinition<Name extends string, Schema extends z.ZodObject> = {
  // Must match the tool's key in ./registry, which is the name the model sees.
  name: Name;
  description: string;
  approval: Approval;
  inputSchema: Schema;
};

// Every tool declares itself with this. It returns the definition unchanged: it only checks the shape
// here, not at a distant call site, and keeps the exact name and schema types.
export function defineTool<Name extends string, Schema extends z.ZodObject>(definition: ToolDefinition<Name, Schema>) {
  return definition;
}

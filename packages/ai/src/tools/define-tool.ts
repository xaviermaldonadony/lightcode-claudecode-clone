import type { z } from 'zod';

// 'auto' runs at once; 'ask' waits for the user's approval in the CLI.
export type Approval = 'auto' | 'ask';

// Every tool file declares its tool with this. It returns the definition unchanged and keeps its exact
// types; it only makes a wrong shape (e.g. a non-object input schema) fail here, not at a distant call site.
export function defineTool<S extends z.ZodObject>(definition: { description: string; approval: Approval; inputSchema: S }) {
  return definition;
}

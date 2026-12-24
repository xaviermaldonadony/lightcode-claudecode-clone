import type { z } from 'zod';
import type { ToolResultOutput } from '../protocol';
import type { Approval, ToolDefinition } from './define-tool';
import type { Workspace } from './lib/workspace';
import type { ToolName } from './registry';

export type ToolContext = { ws: Workspace; signal: AbortSignal };

// What you write in a tool's execute.ts. The input is already checked, and typed from the tool's schema.
type ToolCode<Input> = {
  // One line for the approval prompt and the tool row (a path, or the command).
  summary(input: Input): string;
  // Throw to report a failure to the model. The result is sent to the server, so it must be JSON.
  execute(input: Input, ctx: ToolContext): Promise<ToolResultOutput>;
};

// What the rest of the CLI calls. The input is unknown because it comes from the model: it is checked first.
export type Executor<Name extends ToolName = ToolName> = {
  name: Name;
  approval: Approval;
  // Empty for invalid (e.g. incomplete) input.
  summarize(input: unknown): string;
  // Rejects on invalid input, a guardrail violation, or a failed operation.
  run(input: unknown, ctx: ToolContext): Promise<ToolResultOutput>;
};

// Joins a tool's definition and its code. The code only ever sees input that passed the definition's schema.
export function defineExecutor<Name extends ToolName, Schema extends z.ZodObject>(
  { name, approval, inputSchema }: ToolDefinition<Name, Schema>,
  code: ToolCode<z.infer<Schema>>,
): Executor<Name> {
  return {
    name,
    approval,
    summarize: (input) => {
      const parsed = inputSchema.safeParse(input);
      return parsed.success ? code.summary(parsed.data) : '';
    },
    // async, so invalid input rejects like any other failure instead of throwing at the caller.
    run: async (input, ctx) => code.execute(inputSchema.parse(input), ctx),
  };
}

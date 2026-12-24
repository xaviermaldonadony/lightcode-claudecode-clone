import type { ToolResultOutput } from '../protocol';
import type { Workspace } from './lib/workspace';
import { toolDefinitions, type ToolInput, type ToolName } from './registry';

export type ToolContext = { ws: Workspace; signal: AbortSignal };

// What the rest of the CLI sees of a tool. Input is untyped here: run() parses it with the shared schema.
export type Executor = {
  name: ToolName;
  // 'auto' runs at once; 'ask' waits for the user's approval.
  approval: 'auto' | 'ask';
  // One line for the approval prompt and the tool row (a path, or the command).
  summarize(input: unknown): string;
  // Throws on invalid input, a guardrail violation, or a failed operation.
  // The result is sent to the server, so it must be JSON.
  run(input: unknown, ctx: ToolContext): Promise<ToolResultOutput>;
};

type Implementation<N extends ToolName> = {
  approval: 'auto' | 'ask';
  summary(input: ToolInput<N>): string;
  execute(input: ToolInput<N>, ctx: ToolContext): Promise<ToolResultOutput>;
};

// Ties an executor to its definition in ./registry: the input is parsed with that schema and typed from it.
export function defineExecutor<N extends ToolName>(name: N, impl: Implementation<N>): Executor {
  const schema = toolDefinitions[name].inputSchema;
  // TS can't tell that name N selects the schema whose output is ToolInput<N>, so it sees a union
  // over all tools. The cast is sound: the value was just parsed by this tool's own schema.
  const parse = (input: unknown) => schema.parse(input) as ToolInput<N>;
  return {
    name,
    approval: impl.approval,
    summarize: (input) => {
      const parsed = schema.safeParse(input);
      return parsed.success ? impl.summary(parsed.data as ToolInput<N>) : '';
    },
    // async, so invalid input rejects like any other failure instead of throwing at the caller.
    run: async (input, ctx) => impl.execute(parse(input), ctx),
  };
}

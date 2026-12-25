import { useCallback, useMemo, useRef, useState } from 'react';
import { isToolInMode, modes, type Mode } from '../modes';
import type { ToolResultOutput } from '../protocol';
import type { Executor } from '../tools/define-executor';
import { getExecutor } from '../tools/executors';
import type { Workspace } from '../tools/lib/workspace';

// What the UI shows for a tool call that hasn't produced a result yet (beyond "running").
export type ToolActivity = 'awaiting' | 'queued' | 'running';

// The result of one tool call, ready to hand to useChat's addToolOutput.
export type ToolOutput = { toolCallId: string; toolName: string } & ({ output: ToolResultOutput } | { errorText: string });

type Call = { toolCallId: string; toolName: string; input: unknown; executor: Executor };

const DENIED_TEXT = 'The user denied this action. Do not retry it unchanged; adapt or ask what they want.';
const STOPPED_TEXT = 'Stopped by the user.';

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// Runs the tools the model asks for, on this machine. 'auto' tools start at once; 'ask' tools wait for approve()/deny(),
// one at a time. A tool outside the turn's mode is refused, whatever the server sent. Every call ends with exactly one report(): an output, or an errorText the model can read.
export function useToolRunner(workspace: Workspace, getMode: () => Mode, report: (output: ToolOutput) => void) {
  // Calls waiting for approval, oldest first. The ref is the truth and the state mirrors it for
  // rendering: two key presses before a re-render must not approve the same call twice.
  const pendingRef = useRef<Call[]>([]);
  const [pending, setPendingState] = useState<Call[]>([]);
  const setPending = useCallback((calls: Call[]) => {
    pendingRef.current = calls;
    setPendingState(calls);
  }, []);
  const [running, setRunning] = useState<ReadonlySet<string>>(new Set());
  const controllers = useRef(new Map<string, AbortController>());
  // After Esc, the tool results must not restart the reply the user just stopped.
  const halted = useRef(false);

  const start = useCallback(
    (call: Call) => {
      const controller = new AbortController();
      controllers.current.set(call.toolCallId, controller);
      setRunning((current) => new Set(current).add(call.toolCallId));
      const finish = (output: ToolOutput) => {
        controllers.current.delete(call.toolCallId);
        report(output);
        setRunning((current) => {
          const next = new Set(current);
          next.delete(call.toolCallId);
          return next;
        });
      };
      call.executor.run(call.input, { ws: workspace, signal: controller.signal }).then(
        (output) => finish({ toolCallId: call.toolCallId, toolName: call.toolName, output }),
        (error: unknown) =>
          finish({
            toolCallId: call.toolCallId,
            toolName: call.toolName,
            errorText: controller.signal.aborted ? STOPPED_TEXT : messageOf(error),
          }),
      );
    },
    [report, workspace],
  );

  // Pass to useChat's onToolCall. Don't await anything here (the AI SDK warns about deadlocks).
  const onToolCall = useCallback(
    (toolCall: { toolCallId: string; toolName: string; input: unknown; dynamic?: boolean }) => {
      const executor = getExecutor(toolCall.toolName);
      if (toolCall.dynamic || !executor) {
        report({ toolCallId: toolCall.toolCallId, toolName: toolCall.toolName, errorText: `Unknown tool: ${toolCall.toolName}` });
        return;
      }
      const mode = getMode();
      if (!isToolInMode(mode, executor.name)) {
        const errorText = `${executor.name} is not available in ${modes[mode].label} mode.`;
        report({ toolCallId: toolCall.toolCallId, toolName: toolCall.toolName, errorText });
        return;
      }
      const call = { toolCallId: toolCall.toolCallId, toolName: toolCall.toolName, input: toolCall.input, executor };
      if (executor.approval === 'auto') start(call);
      else setPending([...pendingRef.current, call]);
    },
    [getMode, report, setPending, start],
  );

  const approve = useCallback(() => {
    const [next, ...rest] = pendingRef.current;
    if (!next) return;
    setPending(rest);
    start(next);
  }, [setPending, start]);

  const deny = useCallback(() => {
    const [next, ...rest] = pendingRef.current;
    if (!next) return;
    setPending(rest);
    report({ toolCallId: next.toolCallId, toolName: next.toolName, errorText: DENIED_TEXT });
  }, [report, setPending]);

  // Esc: abort running tools and refuse the waiting ones.
  const haltAll = useCallback(() => {
    halted.current = true;
    for (const controller of controllers.current.values()) controller.abort();
    const waiting = pendingRef.current;
    setPending([]);
    for (const call of waiting) report({ toolCallId: call.toolCallId, toolName: call.toolName, errorText: STOPPED_TEXT });
  }, [report, setPending]);

  // A new user message starts a fresh turn: results may restart the reply again.
  const resume = useCallback(() => {
    halted.current = false;
  }, []);

  const isHalted = useCallback(() => halted.current, []);

  const activity = useMemo(() => {
    const map = new Map<string, ToolActivity>();
    pending.forEach((call, index) => map.set(call.toolCallId, index === 0 ? 'awaiting' : 'queued'));
    for (const id of running) map.set(id, 'running');
    return map;
  }, [pending, running]);

  const current = pending[0];
  return {
    activity,
    // Waiting for the user's yes/no, or still running.
    active: pending.length > 0 || running.size > 0,
    awaiting: current ? { toolName: current.toolName, summary: current.executor.summarize(current.input) } : null,
    onToolCall,
    approve,
    deny,
    haltAll,
    resume,
    isHalted,
  };
}

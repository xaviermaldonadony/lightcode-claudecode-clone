import { useChat } from '@ai-sdk/react';
import { lastAssistantMessageIsCompleteWithToolCalls } from 'ai';
import { useCallback, useMemo, useRef, useState } from 'react';
import type { CodingMessage } from '../messages';
import { defaultMode, type Mode } from '../modes';
import { createWorkspace } from '../tools/lib/workspace';
import type { ToolName } from '../tools/registry';
import { createCodingTransport } from './transport';
import { useToolRunner, type ToolOutput } from './use-tool-runner';

type CodingChatOptions = {
  sessionId: string;
  // Read only on mount (as in useChat): remount with a new key to switch sessions.
  initialMessages: CodingMessage[];
  // The session's messages endpoint. Passed in, so this package doesn't depend on the server app.
  api: string;
  // The agent can only touch files under this directory.
  cwd: string;
};

// One chat session with the coding agent: streams replies, runs the tools the model asks for on this
// machine, and sends their results back until the reply is done.
export function useCodingChat({ sessionId, initialMessages, api, cwd }: CodingChatOptions) {
  const workspace = useMemo(() => createWorkspace(cwd), [cwd]);

  // The mode of the current turn, set by send(). Tool results go back in the same mode, even if the user has
  // picked another one since. The ref is the truth (requests read it) and the state mirrors it for rendering.
  const turnModeRef = useRef<Mode>(defaultMode);
  const [turnMode, setTurnMode] = useState<Mode>(defaultMode);
  const getMode = useCallback(() => turnModeRef.current, []);

  // Tool calls whose results the server hasn't seen yet; they are sent with the next request.
  const unsent = useRef(new Set<string>());
  // Set after useChat, because addToolOutput comes from it while the runner is needed to create it.
  const reportRef = useRef<(output: ToolOutput) => void>(() => {});
  const report = useCallback((output: ToolOutput) => reportRef.current(output), []);
  const runner = useToolRunner(workspace, getMode, report);

  const transport = useMemo(
    () => createCodingTransport({ api, cwd: workspace.root, getMode, unsent: unsent.current }),
    [api, getMode, workspace],
  );

  const chat = useChat<CodingMessage>({
    id: sessionId,
    messages: initialMessages,
    transport,
    onToolCall: ({ toolCall }) => runner.onToolCall(toolCall),
    // Send the results back so the model can continue, unless the user stopped the reply.
    sendAutomaticallyWhen: ({ messages }) => !runner.isHalted() && lastAssistantMessageIsCompleteWithToolCalls({ messages }),
  });
  reportRef.current = (output) => {
    unsent.current.add(output.toolCallId);
    // addToolOutput matches on toolCallId and only uses the name for typing. An unknown name (reported
    // back as an error) isn't a ToolName, hence the cast.
    const tool = output.toolName as ToolName;
    if ('errorText' in output) {
      void chat.addToolOutput({ state: 'output-error', tool, toolCallId: output.toolCallId, errorText: output.errorText });
    } else {
      void chat.addToolOutput({ tool, toolCallId: output.toolCallId, output: output.output });
    }
  };

  const streaming = chat.status === 'submitted' || chat.status === 'streaming';
  // Tools running or waiting for approval also keep a new message from being sent.
  const busy = streaming || runner.active;

  return {
    messages: chat.messages,
    status: chat.status,
    error: chat.error,
    streaming,
    busy,
    // The mode the current (or last) turn runs in.
    turnMode,
    // Tool calls waiting for approval or running, by tool call id.
    toolActivity: runner.activity,
    // The tool call that needs approve() or deny() next, if any.
    awaiting: runner.awaiting,
    approve: runner.approve,
    deny: runner.deny,
    // Sends a user message; the whole turn runs in this mode. Returns false, sending nothing, while busy.
    send(text: string, mode: Mode): boolean {
      if (busy) return false;
      runner.resume();
      turnModeRef.current = mode;
      setTurnMode(mode);
      // The server sets its own mode part; this one is for showing the message before a reload.
      void chat.sendMessage({ parts: [{ type: 'data-mode', data: { mode } }, { type: 'text', text }] });
      return true;
    },
    // Stops the reply, aborts running tools and refuses waiting ones.
    stop() {
      runner.haltAll();
      if (streaming) void chat.stop();
    },
  };
}

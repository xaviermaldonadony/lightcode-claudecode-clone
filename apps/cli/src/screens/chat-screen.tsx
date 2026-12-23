import { useChat } from '@ai-sdk/react';
import type { CodingMessage } from '@lightcode/server/agent';
import type { ToolName } from '@lightcode/tools';
import { createWorkspace } from '@lightcode/tools/execute';
import { TextAttributes } from '@opentui/core';
import { useKeyboard } from '@opentui/react';
import { DefaultChatTransport, isToolUIPart, lastAssistantMessageIsCompleteWithToolCalls } from 'ai';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useParams } from 'react-router';
import { z } from 'zod';
import { ChatLayout } from '../components/chat-layout';
import { ChatMessage } from '../components/chat-message';
import { PromptInput } from '../components/prompt-input';
import { getSession, sessionMessagesUrl, type Session } from '../lib/client';
import { useToolRunner, type ToolOutput } from '../lib/use-tool-runner';

// Set by the home screen for a new session: the prompt to send as its first message.
export const chatStateSchema = z.object({ prompt: z.string().trim().min(1).optional() });
export type ChatState = z.infer<typeof chatStateSchema>;

const chatParamsSchema = z.object({ id: z.string().min(1) });

type Loaded = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; session: Session };

// /sessions/:id. Loads the session first: useChat reads its initial messages only on mount.
export function ChatScreen() {
  const params = chatParamsSchema.safeParse(useParams());
  const id = params.success ? params.data.id : null;
  const state = chatStateSchema.safeParse(useLocation().state);
  const prompt = state.success ? state.data.prompt : undefined;

  const [loaded, setLoaded] = useState<Loaded>({ status: 'loading' });

  useEffect(() => {
    if (!id) return;
    // Ignore a response that arrives after leaving or switching sessions.
    let cancelled = false;
    setLoaded({ status: 'loading' });
    getSession(id).then(
      (session) => !cancelled && setLoaded({ status: 'ready', session }),
      (e: unknown) => !cancelled && setLoaded({ status: 'error', message: e instanceof Error ? e.message : String(e) }),
    );
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (!id || loaded.status !== 'ready') {
    return (
      <box alignItems='center' justifyContent='center' flexGrow={1} paddingX={2}>
        {!id && <text fg='red'>Missing session id</text>}
        {id && loaded.status === 'loading' && <text attributes={TextAttributes.DIM}>Loading...</text>}
        {id && loaded.status === 'error' && <text fg='red'>{loaded.message}</text>}
      </box>
    );
  }

  // key: a different session gets a fresh useChat with its own history.
  return <ChatSession key={loaded.session.id} session={loaded.session} prompt={prompt} />;
}

// One tool call's result in the request body (toolResultSchema on the server).
type ToolResultBody = { toolCallId: string; output: unknown } | { toolCallId: string; errorText: string };

type ChatSessionProps = { session: Session; prompt?: string };

function ChatSession({ session, prompt }: ChatSessionProps) {
  // The agent can only touch files under the directory the CLI was started in.
  const workspace = useMemo(() => createWorkspace(process.cwd()), []);

  // Tool calls whose results the server hasn't seen yet; they are sent with the next request.
  const unsent = useRef(new Set<string>());
  // Set after useChat, because addToolOutput comes from it while the runner is needed to create it.
  const reportRef = useRef<(output: ToolOutput) => void>(() => {});
  const report = useCallback((output: ToolOutput) => reportRef.current(output), []);
  const runner = useToolRunner(workspace, report);

  // The server loads the history, so send only what is new: the user's message, or the results of the
  // tools the last reply asked for. `environment` is prompt text for the model, not an access path.
  // Keep this body in sync with sendMessageSchema in apps/server/src/routes/sessions.ts.
  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: sessionMessagesUrl(session.id),
        prepareSendMessagesRequest: ({ messages }) => {
          const environment = {
            cwd: workspace.root,
            platform: process.platform,
            shell: process.env.SHELL,
            date: new Date().toISOString().slice(0, 10),
          };
          const last = messages.at(-1);
          if (last?.role !== 'assistant') {
            unsent.current.clear();
            return { body: { message: last, environment } };
          }
          const toolResults = last.parts.flatMap((part): ToolResultBody[] => {
            if (!isToolUIPart(part) || !unsent.current.has(part.toolCallId)) return [];
            if (part.state === 'output-available') return [{ toolCallId: part.toolCallId, output: part.output }];
            if (part.state === 'output-error') return [{ toolCallId: part.toolCallId, errorText: part.errorText }];
            return [];
          });
          unsent.current.clear();
          return { body: { toolResults, environment } };
        },
      }),
    [session.id, workspace],
  );

  const { messages, sendMessage, addToolOutput, status, error, stop } = useChat<CodingMessage>({
    id: session.id,
    messages: session.messages,
    transport,
    onToolCall: ({ toolCall }) => runner.onToolCall(toolCall),
    // Send the results back so the model can continue, unless the user pressed Esc.
    sendAutomaticallyWhen: ({ messages }) => !runner.isHalted() && lastAssistantMessageIsCompleteWithToolCalls({ messages }),
  });
  reportRef.current = (output) => {
    unsent.current.add(output.toolCallId);
    // addToolOutput matches on toolCallId and only uses the name for typing. An unknown name (reported
    // back as an error) isn't a ToolName, hence the cast.
    const tool = output.toolName as ToolName;
    if ('errorText' in output) {
      void addToolOutput({ state: 'output-error', tool, toolCallId: output.toolCallId, errorText: output.errorText });
    } else {
      void addToolOutput({ tool, toolCallId: output.toolCallId, output: output.output });
    }
  };
  const streaming = status === 'submitted' || status === 'streaming';
  // Tools running or waiting for approval also keep the input from sending a new message.
  const busy = streaming || runner.active;

  // Send the home screen's prompt once, and only into an empty session, so revisiting never resends it.
  const sent = useRef(false);
  useEffect(() => {
    if (!prompt || sent.current || session.messages.length > 0) return;
    sent.current = true;
    runner.resume();
    void sendMessage({ text: prompt });
  }, [prompt, sendMessage, runner, session.messages.length]);

  // The textarea holds focus, so use Enter/Esc (not bare letters). While a tool waits for approval,
  // Enter runs it and Esc refuses it; otherwise Esc stops the reply and any running tools.
  useKeyboard((key) => {
    if (runner.awaiting) {
      if (key.name === 'return') return runner.approve();
      if (key.name === 'escape') return runner.deny();
    }
    if (key.name === 'escape' && busy) {
      runner.haltAll();
      if (streaming) void stop();
    }
  });

  function handleSubmit(text: string) {
    // Keep the input text while a reply is in flight.
    if (busy) return false;
    runner.resume();
    void sendMessage({ text });
  }

  return (
    <box flexGrow={1} paddingLeft={6} paddingRight={2} paddingY={1}>
      <ChatLayout
        footer={
          <>
            {status === 'submitted' && <text attributes={TextAttributes.DIM}>Thinking...</text>}
            {status === 'streaming' && <text attributes={TextAttributes.DIM}>Esc to stop</text>}
            {runner.awaiting && (
              <text fg='yellow'>{`Run ${runner.awaiting.toolName}: ${runner.awaiting.summary}?  Enter to run, Esc to refuse`}</text>
            )}
            <PromptInput onSubmit={handleSubmit} placeholder='Ask a follow-up...' />
          </>
        }
      >
        <text attributes={TextAttributes.DIM}>{session.title}</text>
        {messages.map((message) => (
          <ChatMessage key={message.id} message={message} toolActivity={runner.activity} idle={!streaming} />
        ))}
        {/* Request and stream errors both land here; useChat has no error message part. */}
        {error && <text fg='red'>{error.message}</text>}
      </ChatLayout>
    </box>
  );
}

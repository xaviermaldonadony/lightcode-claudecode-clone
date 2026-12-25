import { useState } from 'react';
import { TextAttributes } from '@opentui/core';
import { generatePath, useNavigate } from 'react-router';
import { HomeHeader } from '../components/home-header';
import { ModeIndicator } from '../components/mode-indicator';
import { PromptInput } from '../components/prompt-input';
import { createSession } from '../lib/client';
import { useMode } from '../lib/use-mode';
import { commands } from '../routes/commands';
import { paths } from '../routes/paths';
import type { ChatState } from './chat-screen';

// A single word starting with "/" and no other "/" (so file paths stay prompts).
const COMMAND_PATTERN = /^\/[^\s/]+$/;

export function HomeScreen() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  // Fixed once the session is being created: the prompt goes out in the mode it was submitted in.
  const mode = useMode({ enabled: !creating });

  // Create the session before navigating: the chat screen then streams the reply under its final URL.
  async function startSession(prompt: string) {
    setCreating(true);
    try {
      const { id } = await createSession(prompt);
      navigate(generatePath(paths.session, { id }), { state: { prompt, mode } satisfies ChatState });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setCreating(false);
    }
  }

  function handleSubmit(value: string) {
    if (creating) return false;
    setError(null);
    const command = value.trim();

    if (COMMAND_PATTERN.test(command)) {
      const path = commands[command];
      if (!path) {
        setError(`Unknown command: ${command}`);
        return false;
      }
      navigate(path);
      return;
    }

    // Keep the text until we navigate away, so a failed request can be retried.
    void startSession(value);
    return false;
  }

  return (
    <box alignItems='center' justifyContent='center' flexGrow={1} gap={1} paddingX={2}>
      <HomeHeader />
      <box width='100%' maxWidth={72}>
        <PromptInput onSubmit={handleSubmit} />
        <ModeIndicator mode={mode} />
      </box>
      {creating && <text attributes={TextAttributes.DIM}>Creating session...</text>}
      {error && <text fg='red'>{error}</text>}
    </box>
  );
}

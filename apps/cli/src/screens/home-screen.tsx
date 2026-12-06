import { useState } from 'react';
import { useNavigate } from 'react-router';
import { HomeHeader } from '../components/home-header';
import { HomePrompt } from '../components/home-prompt';
import { commands } from '../routes/commands';
import { paths } from '../routes/paths';
import type { ChatState } from './chat-screen';

// A single word starting with "/" and no other "/" (so file paths stay prompts).
const COMMAND_PATTERN = /^\/[^\s/]+$/;

export function HomeScreen() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(value: string) {
    setError(null);

    if (COMMAND_PATTERN.test(value)) {
      const path = commands[value];
      if (!path) {
        setError(`Unknown command: ${value}`);
        return false;
      }
      navigate(path);
      return;
    }

    navigate(paths.chat, { state: { prompt: value } satisfies ChatState });
  }

  return (
    <box alignItems='center' justifyContent='center' flexGrow={1} gap={1} paddingX={2}>
      <HomeHeader />
      <HomePrompt onSubmit={handleSubmit} />
      {error && <text fg='red'>{error}</text>}
    </box>
  );
}

import { paths } from './paths';

// Slash commands typed in the prompt, mapped to the screen they open.
export const commands: Record<string, string> = {
  '/settings': paths.settings,
  '/about': paths.about,
};

import { generatePath } from 'react-router';
import { paths } from './paths';

// TEMPORARY: open a saved session until there's a session list screen.
// Paste an id from `bun db:studio` (Session table) or:
//   psql -d lightcode -c 'select id, title from "Session" order by "updatedAt" desc limit 5;'
const RESUME_SESSION_ID = 'paste-a-session-id-here';

// Slash commands typed in the prompt, mapped to the screen they open.
export const commands: Record<string, string> = {
  '/resume': generatePath(paths.session, { id: RESUME_SESSION_ID }),
};

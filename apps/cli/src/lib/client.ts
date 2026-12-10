import { hc } from 'hono/client';
import type { AppType } from '@lightcode/server/app';
import { SERVER_URL } from './env';

export const client = hc<AppType>(SERVER_URL);

// Used by useChat on the chat screen. RPC type-checks the path only;
// the AI SDK sends the request with its own fetch, so body and response are untyped.
export const chatUrl = client.api.chat.$url().toString();

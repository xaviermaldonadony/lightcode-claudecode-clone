import { hc } from 'hono/client';
import type { AppType } from '@lightcode/server/app';

const BASE_URL = process.env.SERVER_URL ?? 'http://localhost:3000';

export const client = hc<AppType>(BASE_URL);

export function getHealth() {
  return client.api.health.$get().then((res) => res.json());
}

import { Hono } from 'hono';
import type { Health } from '@lightcode/shared';

export const routes = new Hono()
  // Standardized JSON response
  .get('/', (c) => {
    return c.json({
      message: 'Welcome to the Bun + Hono lightweight server!',
      status: 'ok',
      timestamp: new Date().toISOString(),
    });
  })
  .get('/api/health', (c) => {
    return c.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
    });
  });

export type AppType = typeof routes;

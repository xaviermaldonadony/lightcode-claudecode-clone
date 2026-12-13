import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { logger } from 'hono/logger';
import { sessionsRoutes } from './routes/sessions';

// Mount each route group from src/routes/ here. Keep it chained so AppType
// carries every route's types to the CLI's RPC client.
// Every error response has the same shape: { success: false, message }.
export const app = new Hono()
  .use(logger())
  .basePath('/api')
  .route('/sessions', sessionsRoutes)
  .notFound((c) => c.json({ success: false, message: 'Not Found' }, 404))
  .onError((err, c) => {
    // Client errors thrown by routes and middleware, with their own status.
    if (err instanceof HTTPException) {
      return c.json({ success: false, message: err.message }, err.status);
    }
    console.error(err);
    return c.json({ success: false, message: err.message || 'Internal Server Error' }, 500);
  });

export type AppType = typeof app;

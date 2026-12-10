import { Hono } from 'hono';
import { chatRoutes } from './routes/chat';

// Mount each route group from src/routes/ here. Keep it chained so AppType
// carries every route's types to the CLI's RPC client.
export const app = new Hono()
  .basePath('/api')
  .route('/chat', chatRoutes)
  .onError((err, c) => {
    console.error(err);
    return c.json({ success: false, message: err.message || 'Internal Server Error' }, 500);
  });

export type AppType = typeof app;

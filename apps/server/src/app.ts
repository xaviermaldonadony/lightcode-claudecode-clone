import { Hono } from 'hono';
import type { Health } from '@lightcode/shared';
import { createTextStreamResponse, streamText, toTextStream } from 'ai';
import { anthropic } from '@ai-sdk/anthropic';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';

const promptSchema = z.object({
  prompt: z.string().trim().min(1, 'prompt is required'),
});

const streamAi = (prompt: string) =>
  createTextStreamResponse({
    stream: toTextStream({
      stream: streamText({ model: anthropic('claude-haiku-5-5'), prompt }).stream,
    }),
  });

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
  })
  // Temporary: smoke test for AI SDK + Anthropic
  .get('/api/ai', zValidator('query', promptSchema), (c) =>
    streamAi(c.req.valid('query').prompt),
  )
  .post('/api/ai', zValidator('json', promptSchema), (c) =>
    streamAi(c.req.valid('json').prompt),
  );

export type AppType = typeof routes;

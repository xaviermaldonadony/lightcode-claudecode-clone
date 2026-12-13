import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  // Not prisma's env() helper: it throws when unset, and `generate` must work without a .env.
  datasource: { url: process.env.DATABASE_URL },
});

import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client';

// Database rows. The CLI imports these with `import type` only.
export type { Message, MessageRole, Run, RunStatus, Session } from './generated/prisma/client';

// Each client opens its own connection pool, so call this once per process.
export function createDb(connectionString: string) {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

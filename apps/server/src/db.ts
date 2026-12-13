import { createDb } from '@lightcode/db';
import { z } from 'zod';

const envSchema = z.object({ DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }) });

// The one database client for the server process.
export const db = createDb(envSchema.parse(process.env).DATABASE_URL);

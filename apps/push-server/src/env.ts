import { createEnv, environmentSchema } from '@invm/environments';
import { z } from 'zod';

export const env = createEnv({
  client: {
    ENVIRONMENT: environmentSchema
  },
  server: {
    INVENTORY_DB_USERNAME: z.string().min(1),
    INVENTORY_DB_PASSWORD: z.string().min(1),
    INVENTORY_DB_HOST: z.string().min(1),
    INVENTORY_DB_DIRECT_HOST: z.string().min(1),
    INVENTORY_DB_PORT: z.string().min(1).transform(Number),
    INVENTORY_DB_NAME: z.string().min(1),
    BETTER_AUTH_SECRET: z.string().min(1),
    PORT: z.string().min(1).transform(Number)
  },
  runtimeEnv: {
    ENVIRONMENT: process.env.ENVIRONMENT,
    INVENTORY_DB_USERNAME: process.env.INVENTORY_DB_USERNAME,
    INVENTORY_DB_PASSWORD: process.env.INVENTORY_DB_PASSWORD,
    INVENTORY_DB_HOST: process.env.INVENTORY_DB_HOST,
    INVENTORY_DB_DIRECT_HOST: process.env.INVENTORY_DB_DIRECT_HOST,
    INVENTORY_DB_PORT: process.env.INVENTORY_DB_PORT,
    INVENTORY_DB_NAME: process.env.INVENTORY_DB_NAME,
    BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
    PORT: process.env.PORT
  }
});

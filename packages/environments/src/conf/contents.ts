import { z } from 'zod';
import { pushServerValidator, webValidator } from './validators';
import { env } from '../lib/env';
import { EnvContents } from '../lib/types';
import { createEnvWithValidator } from '../lib/utils';

function toWsUrl(httpUrl: string): string {
  return httpUrl.replace(/^https:/i, 'wss:').replace(/^http:/i, 'ws:');
}

export const appEnvContents: Record<string, EnvContents<z.ZodObject>> = {
  web: createEnvWithValidator(webValidator, {
    dir: 'apps/web',
    envVars: {
      NEXT_PUBLIC_ENVIRONMENT: env.environment,
      NEXT_PUBLIC_API_BASE_URL: env.api.baseUrl,
      NEXT_PUBLIC_WEB_BASE_URL: env.web.baseUrl,

      INVENTORY_DB_USERNAME: env.inventory_db.username,
      INVENTORY_DB_PASSWORD: env.inventory_db.password,
      INVENTORY_DB_HOST: env.inventory_db.host,
      INVENTORY_DB_PORT: env.inventory_db.port,
      INVENTORY_DB_NAME: env.inventory_db.dbName,
      BETTER_AUTH_SECRET: env.web.betterAuthSecret,
      GOOGLE_CLIENT_ID: env.web.googleClientId,
      GOOGLE_CLIENT_SECRET: env.web.googleClientSecret,
      NEXT_PUBLIC_PUSH_SERVER_WS_URL: toWsUrl(env.web.pushServerUrl),
      GT_PROJECT_ID: env.web.gtProjectId,
      GT_API_KEY: env.web.gtApiKey
    }
  }),
  pushServer: createEnvWithValidator(pushServerValidator, {
    dir: 'apps/push-server',
    envVars: {
      ENVIRONMENT: env.environment,

      INVENTORY_DB_USERNAME: env.inventory_db.username,
      INVENTORY_DB_PASSWORD: env.inventory_db.password,
      INVENTORY_DB_HOST: env.inventory_db.host,
      INVENTORY_DB_DIRECT_HOST: env.inventory_db.directHost,
      INVENTORY_DB_PORT: env.inventory_db.port,
      INVENTORY_DB_NAME: env.inventory_db.dbName,
      BETTER_AUTH_SECRET: env.web.betterAuthSecret,
      PORT: 4000
    }
  })
};

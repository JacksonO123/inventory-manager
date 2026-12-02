import { Client } from 'pg';
import { env } from './env';
import { getConnectionUrl } from '@invm/inventory-db-utils';

const connectionString = getConnectionUrl(
  env.INVENTORY_DB_USERNAME,
  env.INVENTORY_DB_PASSWORD,
  env.INVENTORY_DB_DIRECT_HOST,
  env.INVENTORY_DB_PORT,
  env.INVENTORY_DB_NAME
);

export function createListenClient() {
  return new Client({ connectionString, ssl: env.ENVIRONMENT === 'production' });
}

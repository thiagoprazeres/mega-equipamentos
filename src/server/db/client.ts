import { AsyncLocalStorage } from 'node:async_hooks';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { runtimeConfig } from '../runtime-config';
import * as schema from './schema';

function openDb(url: string) {
  const client = postgres(url, { prepare: false, max: 2, ssl: 'require', connect_timeout: 10 });
  return { client, db: drizzle(client, { schema }) };
}

const databaseScope = new AsyncLocalStorage<{ connection?: ReturnType<typeof openDb> }>();

export function getDb() {
  const scope = databaseScope.getStore();
  if (!scope) throw new Error('Database called outside a request.');
  const url = runtimeConfig.getStore()?.DATABASE_URL?.trim();
  if (!url) throw new Error('DATABASE_URL is not configured.');
  scope.connection ??= openDb(url);
  return scope.connection.db;
}

export async function withDatabaseScope<T>(callback: () => Promise<T>): Promise<T> {
  const scope: { connection?: ReturnType<typeof openDb> } = {};
  return databaseScope.run(scope, async () => {
    try {
      return await callback();
    } finally {
      await scope.connection?.client.end({ timeout: 1 }).catch(() => undefined);
    }
  });
}

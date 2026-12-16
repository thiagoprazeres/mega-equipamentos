import { AsyncLocalStorage } from 'node:async_hooks';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { runtimeConfig } from '../runtime-config';
import * as schema from './schema';

function openDb(url: string, throughHyperdrive: boolean) {
  const client = postgres(url, {
    // Até 4 consultas da mesma requisição em paralelo (o Workers permite 6 conexões
    // simultâneas, e a autenticação usa outras duas via fetch).
    max: 4,
    connect_timeout: 10,
    ...(throughHyperdrive ? { fetch_types: false } : { prepare: false, ssl: 'require' as const }),
  });
  return { client, db: drizzle(client, { schema }) };
}

const databaseScope = new AsyncLocalStorage<{ connection?: ReturnType<typeof openDb> }>();

export function getDb() {
  const scope = databaseScope.getStore();
  if (!scope) throw new Error('Database called outside a request.');
  const config = runtimeConfig.getStore();
  const binding = config?.HYPERDRIVE;
  const url = binding?.connectionString ?? config?.DATABASE_URL?.trim();
  if (!url) throw new Error('DATABASE_URL is not configured.');
  scope.connection ??= openDb(url, Boolean(binding));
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

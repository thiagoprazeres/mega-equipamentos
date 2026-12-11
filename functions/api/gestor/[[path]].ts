import { withDatabaseScope } from '../../../src/server/db/client';
import { handler } from '../../../src/server/gestor-api';
import { runtimeConfig } from '../../../src/server/runtime-config';

export const onRequest: PagesFunction<Env> = async ({ request, env }) => {
  const url = new URL(request.url);
  const body = request.method === 'GET' || request.method === 'HEAD' || request.method === 'OPTIONS'
    ? null
    : await request.text();
  const result = await runtimeConfig.run(env, () => withDatabaseScope(() => handler({
    httpMethod: request.method,
    path: url.pathname,
    headers: Object.fromEntries(request.headers),
    queryStringParameters: Object.fromEntries(url.searchParams),
    body,
  })));
  return new Response(result.body, { status: result.statusCode, headers: result.headers });
};

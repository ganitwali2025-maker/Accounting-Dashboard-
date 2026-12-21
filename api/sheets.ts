import type { IncomingMessage, ServerResponse } from 'node:http';
import { createSheetsMiddleware } from '../server/sheetsApi.ts';

const sheetsMiddleware = createSheetsMiddleware();

type VercelRequestLike = IncomingMessage & {
  body?: unknown;
  query?: Record<string, string | string[] | undefined>;
};

export default async function handler(
  req: VercelRequestLike,
  res: ServerResponse,
): Promise<void> {
  const queryRoute = req.query?.route;
  const rawRoute = Array.isArray(queryRoute) ? queryRoute.join('/') : queryRoute;
  if (rawRoute) {
    const clean = rawRoute.replace(/^\/+/, '');
    req.url = `/${clean}`;
  }
  await sheetsMiddleware(req, res);
}

import { createAuthMiddleware } from '../server/authCore.mjs';

const authMiddleware = createAuthMiddleware();

export default async function handler(req, res) {
  try {
    let routeParam = req.query?.route;
    if (!routeParam && req.url) {
      const parsed = new URL(req.url, 'http://localhost');
      routeParam = parsed.searchParams.get('route') ?? undefined;
    }
    const rawRoute = Array.isArray(routeParam) ? routeParam.join('/') : routeParam;
    if (rawRoute) {
      const clean = String(rawRoute).replace(/^\/+/, '');
      req.url = `/${clean}`;
    }
    await authMiddleware(req, res);
  } catch (err) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(
      JSON.stringify({
        ok: false,
        error: err instanceof Error ? err.message : 'Auth API serverless failure.',
      }),
    );
  }
}

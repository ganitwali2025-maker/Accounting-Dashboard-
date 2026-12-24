import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  applySecurityHeaders,
  createAuthMiddleware,
  createSheetsMiddleware,
} from './server/sheetsApi.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const port = Number(process.env.PORT) || 3000;

app.disable('x-powered-by');
app.use((_req, res, next) => {
  applySecurityHeaders(res);
  next();
});
app.use(express.json({ limit: '10mb' }));
app.use('/api/auth', createAuthMiddleware());
app.use('/api/sheets', createSheetsMiddleware());

const distDir = path.resolve(__dirname, 'dist');
app.use(express.static(distDir));
app.get('*', (_req, res) => {
  res.sendFile(path.join(distDir, 'index.html'));
});

app.listen(port, '0.0.0.0', () => {
  console.log(`Payment Dashboard server running on http://localhost:${port}`);
});

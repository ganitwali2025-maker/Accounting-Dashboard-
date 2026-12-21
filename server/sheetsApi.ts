import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  createSheetsMiddleware as createCoreSheetsMiddleware,
  getBackendSheetsConfig as getCoreBackendSheetsConfig,
} from './sheetsCore.mjs';

export interface BackendSheetsConfig {
  scriptUrl: string;
  token: string;
}

/**
 * Reads GOOGLE_SCRIPT_URL & GOOGLE_SCRIPT_TOKEN strictly on the backend.
 */
export function getBackendSheetsConfig(): BackendSheetsConfig {
  return getCoreBackendSheetsConfig();
}

/** Connect/Express/Vercel compatible middleware mounted at /api/sheets */
export function createSheetsMiddleware(
  getConfig: () => BackendSheetsConfig = getBackendSheetsConfig,
): (
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse,
  next?: () => void,
) => Promise<void> {
  return createCoreSheetsMiddleware(getConfig);
}

import type { Response } from 'express';
import { AppError } from '../lib/errors';
import type { PrivateStorage } from '../lib/privateStorage';

/**
 * Sends a private file to someone the route has already checked. It downloads instead of
 * opening in the page, is never cached, and the browser must not guess another type for it.
 */
export async function sendPrivateFile(
  res: Response,
  storage: PrivateStorage,
  file: { storageKey: string; fileName: string; mimeType: string },
) {
  const data = await storage.read(file.storageKey);
  if (!data) throw new AppError(404, 'NOT_FOUND', 'This file could not be found.');
  const safeName = file.fileName.replace(/[^\w.\- ]+/g, '_').slice(0, 100) || 'document';
  res.setHeader('Content-Type', file.mimeType);
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  res.send(data);
}

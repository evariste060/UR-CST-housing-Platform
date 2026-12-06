import { Router } from 'express';
import { loadSettings, toPublicSettings } from '../lib/settings';

/** The banner and support contact every page shows. Anyone can read them. */
export const settingsRouter = Router();

settingsRouter.get('/', async (_req, res) => {
  res.json(toPublicSettings(await loadSettings()));
});

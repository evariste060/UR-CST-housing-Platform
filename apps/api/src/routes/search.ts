import { searchParseSchema, type SearchParseInput } from '@urcst/shared';
import { Router } from 'express';
import { parseSmartSearch } from '../lib/smartSearch';
import { validate } from '../middleware/validate';
import { listedSectorNames } from './locations';

export const searchRouter = Router();

searchRouter.post('/parse', validate(searchParseSchema), async (req, res) => {
  const { text } = req.body as SearchParseInput;
  const names = await listedSectorNames();

  res.json({ filters: parseSmartSearch(text, names) });
});

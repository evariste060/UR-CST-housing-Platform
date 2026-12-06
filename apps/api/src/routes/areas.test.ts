import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createTestApp } from '../test/helpers';

describe('GET /api/areas', () => {
  it('starts with the City of Kigali, then lists the places inside a place, A to Z', async () => {
    const { app } = createTestApp();

    const provinces = await request(app).get('/api/areas');
    const districts = await request(app).get('/api/areas?parent=1');

    expect(provinces.body).toMatchObject({ total: 1, page: 1, pageSize: 20 });
    expect(provinces.body.items[0]).toMatchObject({ code: '1', name: 'City of Kigali' });
    expect(districts.body.items.map(({ name }: { name: string }) => name)).toEqual([
      'Gasabo',
      'Kicukiro',
      'Nyarugenge',
    ]);
  });

  it('gives each place a middle point, a box and an outline for the map', async () => {
    const { app } = createTestApp();

    const { body } = await request(app).get('/api/areas?parent=110903');
    const village = body.items.find(({ name }: { name: string }) => name === 'Imena');

    expect(village).toMatchObject({ code: '11090304', level: 'VILLAGE', parentCode: '110903' });
    expect(village.bbox).toHaveLength(4);
    expect(village.outline[0].length).toBeGreaterThan(3);
  });

  it('pages a long list', async () => {
    const { app } = createTestApp();

    const { body } = await request(app).get('/api/areas?parent=1101&pageSize=2&page=2');

    expect(body.items).toHaveLength(2);
    expect(body.total).toBeGreaterThan(2);
  });

  it('rejects a code that is not a number', async () => {
    const { app } = createTestApp();

    expect((await request(app).get('/api/areas?parent=abc')).status).toBe(400);
  });
});

describe('GET /api/areas/:code/path', () => {
  it('gives a village and every place above it, largest first', async () => {
    const { app } = createTestApp();

    const { body } = await request(app).get('/api/areas/11090304/path');

    expect(body.items.map(({ name }: { name: string }) => name)).toEqual([
      'City of Kigali',
      'Nyarugenge',
      'Nyarugenge',
      'Kiyovu',
      'Imena',
    ]);
  });

  it('answers 404 for a place that does not exist', async () => {
    const { app } = createTestApp();

    const res = await request(app).get('/api/areas/99999999/path');

    expect(res.status).toBe(404);
    expect(res.body.error.message).toBe('This place is not in the list. Choose it again.');
  });
});

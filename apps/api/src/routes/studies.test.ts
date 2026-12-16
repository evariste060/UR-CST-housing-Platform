import { currentAcademicYear } from '@urcst/shared';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { clearDatabase, createTestApp, createUser, PASSWORD } from '../test/helpers';

beforeEach(clearDatabase);

const BIRYOGO_VILLAGE = '11090201';
const YEAR = currentAcademicYear();

async function student() {
  const { app } = createTestApp();
  await createUser({ email: 'student@example.com' });
  await createUser({ email: 'landlord@example.com', role: 'LANDLORD' });
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ email: 'student@example.com', password: PASSWORD });
  return { app, agent };
}

const home = {
  studyYear: 'YEAR_1',
  areaCode: BIRYOGO_VILLAGE,
  arrangement: 'RENTED_ALONE',
  rentRwf: 45000,
  foundOnPlatform: true,
};

describe('studies and home', () => {
  it('is for students only', async () => {
    const { app } = await student();
    const landlord = request.agent(app);
    await landlord
      .post('/api/auth/login')
      .send({ email: 'landlord@example.com', password: PASSWORD });
    expect((await request(app).get('/api/me/studies')).status).toBe(401);
    expect((await landlord.get('/api/me/studies')).status).toBe(403);
  });

  it('saves the school and programme', async () => {
    const { agent } = await student();
    expect((await agent.get('/api/me/studies')).body).toEqual({
      school: null,
      programme: null,
      homes: [],
    });

    const { status, body } = await agent
      .put('/api/me/studies')
      .send({ school: 'ICT', programme: '  BSc Computer Science ' });
    expect(status).toBe(200);
    expect(body).toMatchObject({ school: 'ICT', programme: 'BSc Computer Science' });

    const missing = await agent.put('/api/me/studies').send({ programme: 'x' });
    expect(missing.status).toBe(400);
    expect(missing.body.error.fields.school).toBe('Choose your school.');
  });

  it('keeps one home per academic year, with the place in words', async () => {
    const { agent } = await student();
    const saved = await agent.put(`/api/me/studies/homes/${YEAR}`).send(home);
    expect(saved.status).toBe(200);
    expect(saved.body.homes).toEqual([
      expect.objectContaining({
        academicYear: YEAR,
        studyYear: 'YEAR_1',
        place: 'Biryogo, Biryogo, Nyarugenge, Nyarugenge',
        rentRwf: 45000,
        foundOnPlatform: true,
      }),
    ]);

    // Saving the same year again changes it rather than adding a second home.
    const changed = await agent
      .put(`/api/me/studies/homes/${YEAR}`)
      .send({ ...home, studyYear: 'YEAR_2', rentRwf: null });
    expect(changed.body.homes).toHaveLength(1);
    expect(changed.body.homes[0]).toMatchObject({ studyYear: 'YEAR_2', rentRwf: null });

    const removed = await agent.delete(`/api/me/studies/homes/${YEAR}`);
    expect(removed.body.homes).toEqual([]);
  });

  it('asks for a real cell or village and a recent academic year', async () => {
    const { agent } = await student();
    const sector = await agent
      .put(`/api/me/studies/homes/${YEAR}`)
      .send({ ...home, areaCode: '1109' });
    expect(sector.status).toBe(400);
    expect(sector.body.error.fields.areaCode).toBe('Choose at least the cell you live in.');

    const unknown = await agent
      .put(`/api/me/studies/homes/${YEAR}`)
      .send({ ...home, areaCode: '99999999' });
    expect(unknown.status).toBe(400);

    const old = await agent.put('/api/me/studies/homes/2001-2002').send(home);
    expect(old.status).toBe(400);
    expect(old.body.error.fields.academicYear).toBe('Choose one of the academic years shown.');
  });
});

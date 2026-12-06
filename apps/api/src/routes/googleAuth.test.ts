import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../db';
import { clearDatabase, createTestApp, createUser } from '../test/helpers';

beforeEach(clearDatabase);

const ALINE = 'google:g-123:aline@example.com:Aline Keza';

describe('sign in with Google', () => {
  it('asks a new person which account they want before creating one', async () => {
    const { app } = createTestApp();

    const res = await request(app).post('/api/auth/google').send({ credential: ALINE });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      needsAccount: true,
      fullName: 'Aline Keza',
      email: 'aline@example.com',
    });
    expect(await prisma.user.count()).toBe(0);
  });

  it('creates a student account and signs them in', async () => {
    const { app } = createTestApp();
    const agent = request.agent(app);

    const res = await agent.post('/api/auth/google').send({ credential: ALINE, role: 'STUDENT' });

    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ email: 'aline@example.com', role: 'STUDENT' });
    expect((await agent.get('/api/auth/me')).body.user.email).toBe('aline@example.com');
    expect(await prisma.user.findFirst()).toMatchObject({ googleId: 'g-123' });
  });

  it('needs a phone number before creating a landlord account', async () => {
    const { app } = createTestApp();

    const asked = await request(app)
      .post('/api/auth/google')
      .send({ credential: ALINE, role: 'LANDLORD' });
    const bad = await request(app)
      .post('/api/auth/google')
      .send({ credential: ALINE, role: 'LANDLORD', phone: '12' });
    const made = await request(app)
      .post('/api/auth/google')
      .send({ credential: ALINE, role: 'LANDLORD', phone: '0788 000 000' });

    expect(asked.body.needsAccount).toBe(true);
    expect(bad.body.error.fields).toEqual({
      phone: 'Enter a phone number with at least 9 digits, e.g. 0788 000 000.',
    });
    expect(made.body.user).toMatchObject({ role: 'LANDLORD', phone: '0788 000 000' });
    expect(await prisma.landlordProfile.count()).toBe(1);
  });

  it('signs in an existing account with the same email and links Google to it', async () => {
    const { app } = createTestApp();
    const user = await createUser({ email: 'aline@example.com' });

    const res = await request(app).post('/api/auth/google').send({ credential: ALINE });

    expect(res.body.user.id).toBe(user.id);
    expect(await prisma.user.findUnique({ where: { id: user.id } })).toMatchObject({
      googleId: 'g-123',
    });
  });

  it('keeps administrators on their password', async () => {
    const { app } = createTestApp();
    await createUser({ email: 'aline@example.com', role: 'ADMIN' });

    const res = await request(app).post('/api/auth/google').send({ credential: ALINE });

    expect(res.status).toBe(403);
    expect(res.body.error.message).toBe('Administrators log in with their email and password.');
  });

  it('refuses a suspended account', async () => {
    const { app } = createTestApp();
    await createUser({ email: 'aline@example.com', status: 'SUSPENDED' });

    const res = await request(app).post('/api/auth/google').send({ credential: ALINE });

    expect(res.status).toBe(403);
  });

  it('refuses a token Google did not accept', async () => {
    const { app } = createTestApp();

    const res = await request(app).post('/api/auth/google').send({ credential: 'forged' });

    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe('Google sign-in did not work. Please try again.');
  });
});

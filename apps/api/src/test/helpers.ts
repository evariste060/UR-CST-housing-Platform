import type { AccountStatus, Prisma, Role } from '@prisma/client';
import type { SupportMessageInput } from '@urcst/shared';
import bcrypt from 'bcrypt';
import { createApp } from '../app';
import { prisma } from '../db';
import { AppError } from '../lib/errors';
import type { GoogleVerifier } from '../lib/google';
import type { Mailer, NotificationEmail, SupportReplyEmail } from '../lib/mailer';
import { memoryPrivateStorage } from '../lib/privateStorage';
import type { Storage } from '../lib/storage';
import { assertTestDatabase } from './testDatabase';

export const PASSWORD = 'correct-password';

// The tests use few bcrypt rounds, because they create many users.
const passwordHash = bcrypt.hashSync(PASSWORD, 4);

export async function clearDatabase() {
  assertTestDatabase(process.env.DATABASE_URL as string);
  await prisma.$executeRaw`TRUNCATE "ActivityLog", "PasswordReset", "LandlordProfile", "PlatformSettings", "User" CASCADE`;
}

export function createUser(
  overrides: { email?: string; role?: Role; status?: AccountStatus; phone?: string } = {},
) {
  const { role = 'STUDENT', ...rest } = overrides;

  return prisma.user.create({
    data: {
      email: 'person@example.com',
      fullName: 'Test Person',
      passwordHash,
      role,
      landlordProfile: role === 'LANDLORD' ? { create: {} } : undefined,
      ...rest,
    },
  });
}

let nextListing = 1;

/** A real village in Kiyovu cell, Nyarugenge sector, and a pin inside it. */
export const TEST_PLACE = {
  villageCode: '11090304',
  sectorCode: '1109',
  coords: { lat: -1.95223, lng: 30.06478 },
} as const;

/** An approved, available listing with one photo, unless `overrides` says otherwise. */
export async function createListing(
  landlordId: string,
  overrides: Partial<Prisma.PropertyUncheckedCreateInput> = {},
) {
  const number = nextListing++;

  return prisma.property.create({
    data: {
      landlordId,
      villageCode: TEST_PLACE.villageCode,
      sectorCode: TEST_PLACE.sectorCode,
      latitude: TEST_PLACE.coords.lat,
      longitude: TEST_PLACE.coords.lng,
      title: `Listing ${number}`,
      type: 'SINGLE',
      description: 'A tidy room close to campus with good light.',
      landmark: 'Near the market',
      distanceKm: 1,
      rentRwf: 80000,
      water: true,
      electricity: true,
      bathroom: 'PRIVATE',
      security: true,
      selfContained: true,
      reviewStatus: 'APPROVED',
      reviewedAt: new Date(),
      photos: { create: { url: `/uploads/demo/${number}.svg`, position: 0, isCover: true } },
      ...overrides,
    },
  });
}

/** An app whose mailer keeps reset links and support messages instead of printing them. */
export function createTestApp() {
  const sentLinks: string[] = [];
  const supportMessages: SupportMessageInput[] = [];
  const supportReplies: SupportReplyEmail[] = [];
  const notificationEmails: NotificationEmail[] = [];
  const files = new Map<string, Buffer>();
  const storage: Storage = {
    async save(data, extension) {
      const url = `/uploads/listings/${files.size + 1}.${extension}`;
      files.set(url, data);
      return url;
    },
    async remove(url) {
      files.delete(url);
    },
  };
  const mailer: Mailer = {
    async sendPasswordReset(_to, link) {
      sentLinks.push(link);
    },
    async sendSupportMessage(message) {
      supportMessages.push(message);
    },
    async sendSupportReply(reply) {
      supportReplies.push(reply);
    },
    async sendNotification(notice) {
      notificationEmails.push(notice);
    },
  };

  // A Google token in tests is "google:<id>:<email>:<name>".
  const verifyGoogle: GoogleVerifier = async (credential) => {
    const [kind, googleId, email, fullName] = credential.split(':');
    if (kind !== 'google' || !googleId || !email) {
      throw new AppError(
        401,
        'GOOGLE_NOT_ACCEPTED',
        'Google sign-in did not work. Please try again.',
      );
    }
    return { googleId, email, fullName: fullName ?? 'Google Person' };
  };

  const privateStorage = memoryPrivateStorage();

  return {
    app: createApp({ mailer, storage, privateStorage, verifyGoogle }),
    privateFiles: privateStorage.files,
    sentLinks,
    supportMessages,
    supportReplies,
    notificationEmails,
    mailer,
    files,
  };
}

export function tokenFrom(link: string | undefined): string {
  return new URL(link as string).searchParams.get('token') as string;
}

/** A logged-in agent, which keeps the session cookie between requests. */
export async function logIn(app: ReturnType<typeof createTestApp>['app'], email: string) {
  const { default: request } = await import('supertest');
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ email, password: PASSWORD });
  return agent;
}

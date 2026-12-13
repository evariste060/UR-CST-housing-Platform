/**
 * Prepares a live database on every start, without demo data. Safe to run again.
 * - Loads the official places, and the starting neighbourhoods the first time only, so sectors an
 *   administrator removed are not added back.
 * - Creates the first administrator from ADMIN_EMAIL and ADMIN_NAME when there is none. The
 *   account has a random password: use "Forgot password" on the site to choose one.
 */
import { randomBytes } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';
import { loadAreas, loadNeighbourhoods } from './seed/areas';

const prisma = new PrismaClient();

try {
  const before = await prisma.area.count();
  const areaCount = await loadAreas(prisma);
  if (before === 0) {
    await loadNeighbourhoods(prisma);
    console.log(`Loaded ${areaCount} places and the starting neighbourhoods.`);
  }

  await prisma.platformSettings.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });

  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const fullName = process.env.ADMIN_NAME?.trim();
  if (email && fullName && (await prisma.user.count({ where: { role: 'ADMIN' } })) === 0) {
    const passwordHash = await bcrypt.hash(randomBytes(32).toString('hex'), 10);
    await prisma.user.create({ data: { email, fullName, role: 'ADMIN', passwordHash } });
    console.log('Created the first administrator. Use "Forgot password" to choose a password.');
  }
} finally {
  await prisma.$disconnect();
}

import { execSync } from 'node:child_process';
import { PrismaClient } from '@prisma/client';
import { loadAreas, loadNeighbourhoods } from '../../prisma/seed/areas';
import { assertTestDatabase, TEST_DATABASE_URL } from './testDatabase';

export default async function setup() {
  assertTestDatabase(TEST_DATABASE_URL);

  try {
    execSync('npx prisma migrate deploy', {
      env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL },
      stdio: 'pipe',
    });
  } catch (error) {
    const output = (error as { stderr?: Buffer }).stderr?.toString() ?? '';
    throw new Error(`Could not prepare the test database. Is Docker running?\n${output}`);
  }

  // The official places are reference data, so tests load them once and never clear them.
  const prisma = new PrismaClient({ datasourceUrl: TEST_DATABASE_URL });
  try {
    await loadAreas(prisma);
    await loadNeighbourhoods(prisma);
  } finally {
    await prisma.$disconnect();
  }
}

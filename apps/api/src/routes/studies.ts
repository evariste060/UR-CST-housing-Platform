import {
  academicYearSchema,
  recentAcademicYears,
  studentHomeSchema,
  studiesSchema,
  type MyStudies,
} from '@urcst/shared';
import { Router } from 'express';
import type { z } from 'zod';
import { prisma } from '../db';
import { AppError } from '../lib/errors';
import { placeLines } from '../lib/places';
import { requireAuth, requireRole } from '../middleware/auth';
import { validate } from '../middleware/validate';

/**
 * What a student says about their studies and where they live each academic year. Only the
 * student and administrators' reports use it; landlords and other students never see it.
 */

async function myStudies(userId: string): Promise<MyStudies> {
  const [user, homes] = await Promise.all([
    prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { school: true, programme: true },
    }),
    prisma.studentHome.findMany({ where: { userId }, orderBy: { academicYear: 'desc' } }),
  ]);
  const places = await placeLines(homes.map(({ areaCode }) => areaCode));
  return {
    school: user.school,
    programme: user.programme,
    homes: homes.map((home) => ({
      academicYear: home.academicYear,
      studyYear: home.studyYear,
      areaCode: home.areaCode,
      place: places.get(home.areaCode) ?? home.areaCode,
      arrangement: home.arrangement,
      rentRwf: home.rentRwf,
      foundOnPlatform: home.foundOnPlatform,
      updatedAt: home.updatedAt.toISOString(),
    })),
  };
}

/** One of the academic years the page offers: this one and the three before it. */
function academicYearOf(value: string | undefined) {
  const parsed = academicYearSchema.safeParse(value);
  if (!parsed.success || !recentAcademicYears().includes(parsed.data)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Choose one of the academic years shown.', {
      academicYear: 'Choose one of the academic years shown.',
    });
  }
  return parsed.data;
}

export function studiesRouter() {
  const router = Router();
  router.use(requireAuth, requireRole('STUDENT'));

  router.get('/', async (req, res) => {
    res.json(await myStudies(req.user!.id));
  });

  router.put('/', validate(studiesSchema), async (req, res) => {
    const { school, programme } = req.body as z.output<typeof studiesSchema>;
    await prisma.user.update({ where: { id: req.user!.id }, data: { school, programme } });
    res.json(await myStudies(req.user!.id));
  });

  router.put('/homes/:academicYear', validate(studentHomeSchema), async (req, res) => {
    const academicYear = academicYearOf(req.params.academicYear as string);
    const input = req.body as z.output<typeof studentHomeSchema>;
    const area = await prisma.area.findUnique({
      where: { code: input.areaCode },
      select: { level: true },
    });
    if (!area || (area.level !== 'CELL' && area.level !== 'VILLAGE')) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Please check the highlighted fields.', {
        areaCode: 'Choose at least the cell you live in.',
      });
    }
    const data = {
      studyYear: input.studyYear,
      areaCode: input.areaCode,
      arrangement: input.arrangement,
      rentRwf: input.rentRwf,
      foundOnPlatform: input.foundOnPlatform,
    };
    await prisma.studentHome.upsert({
      where: { userId_academicYear: { userId: req.user!.id, academicYear } },
      create: { userId: req.user!.id, academicYear, ...data },
      update: data,
    });
    res.json(await myStudies(req.user!.id));
  });

  router.delete('/homes/:academicYear', async (req, res) => {
    const academicYear = academicYearOf(req.params.academicYear as string);
    await prisma.studentHome.deleteMany({ where: { userId: req.user!.id, academicYear } });
    res.json(await myStudies(req.user!.id));
  });

  return router;
}

import { z } from 'zod';
import { areaCodeSchema } from './geo';
import { kigaliToday } from './time';

/**
 * What a student tells the platform about their studies and where they live. Students give it
 * themselves, one home for each academic year, so administrators can report, for example, on
 * first-year students living in Biryogo. The platform never checks it and never shows it to
 * landlords or other students.
 */

export const SCHOOLS = ['ARCHITECTURE', 'ENGINEERING', 'ICT', 'SCIENCE', 'MINING'] as const;
export type School = (typeof SCHOOLS)[number];
export const SCHOOL_LABELS: Record<School, string> = {
  ARCHITECTURE: 'Architecture and Built Environment',
  ENGINEERING: 'Engineering',
  ICT: 'Information and Communication Technology',
  SCIENCE: 'Science',
  MINING: 'Mining and Geology',
};

export const STUDY_YEARS = [
  'YEAR_1',
  'YEAR_2',
  'YEAR_3',
  'YEAR_4',
  'YEAR_5',
  'POSTGRADUATE',
] as const;
export type StudyYear = (typeof STUDY_YEARS)[number];
export const STUDY_YEAR_LABELS: Record<StudyYear, string> = {
  YEAR_1: 'Year 1',
  YEAR_2: 'Year 2',
  YEAR_3: 'Year 3',
  YEAR_4: 'Year 4',
  YEAR_5: 'Year 5',
  POSTGRADUATE: 'Postgraduate',
};

export const LIVING_ARRANGEMENTS = [
  'RENTED_ALONE',
  'RENTED_SHARED',
  'PRIVATE_HOSTEL',
  'UNIVERSITY_HOSTEL',
  'FAMILY',
  'OTHER',
] as const;
export type LivingArrangement = (typeof LIVING_ARRANGEMENTS)[number];
export const LIVING_ARRANGEMENT_LABELS: Record<LivingArrangement, string> = {
  RENTED_ALONE: 'Rented a room or house on my own',
  RENTED_SHARED: 'Rented with other students',
  PRIVATE_HOSTEL: 'Private hostel',
  UNIVERSITY_HOSTEL: 'University hostel',
  FAMILY: 'With family or relatives',
  OTHER: 'Somewhere else',
};
/** Arrangements where the student pays rent to a landlord. */
export const RENTED_ARRANGEMENTS: LivingArrangement[] = ['RENTED_ALONE', 'RENTED_SHARED'];

/** "2026-2027". */
export const academicYearSchema = z
  .string()
  .regex(/^\d{4}-\d{4}$/, 'Choose an academic year.')
  .refine((value) => Number(value.slice(5)) === Number(value.slice(0, 4)) + 1, {
    message: 'Choose an academic year.',
  });

/** The academic year starts in September: September 2026 to August 2027 is "2026-2027". */
export function currentAcademicYear(today = kigaliToday()) {
  const year = Number(today.slice(0, 4));
  const start = Number(today.slice(5, 7)) >= 9 ? year : year - 1;
  return `${start}-${start + 1}`;
}

/** The current academic year and the three before it, newest first. */
export function recentAcademicYears(today = kigaliToday()) {
  const start = Number(currentAcademicYear(today).slice(0, 4));
  return [0, 1, 2, 3].map((back) => `${start - back}-${start - back + 1}`);
}

export const academicYearLabel = (value: string) => value.replace('-', '–');

export const studiesSchema = z.object({
  school: z.enum(SCHOOLS, { message: 'Choose your school.' }),
  programme: z
    .string()
    .trim()
    .max(120, 'Use at most 120 characters.')
    .transform((value) => value || null)
    .nullable()
    .default(null),
});
export type StudiesInput = z.input<typeof studiesSchema>;

export const studentHomeSchema = z.object({
  studyYear: z.enum(STUDY_YEARS, { message: 'Choose your year of study.' }),
  /** A cell or a village. */
  areaCode: areaCodeSchema.refine((code) => code.length >= 6, {
    message: 'Choose at least the cell you live in.',
  }),
  arrangement: z.enum(LIVING_ARRANGEMENTS, { message: 'Choose how you live.' }),
  rentRwf: z
    .number({ message: 'Write the rent as a number.' })
    .int('Write the rent in whole francs.')
    .min(1000, 'Write the monthly rent, at least 1,000 RWF.')
    .max(2_000_000, 'Write the monthly rent, at most 2,000,000 RWF.')
    .nullable()
    .default(null),
  foundOnPlatform: z.boolean().default(false),
});
export type StudentHomeInput = z.input<typeof studentHomeSchema>;

export interface StudentHome {
  academicYear: string;
  studyYear: StudyYear;
  areaCode: string;
  /** "Biryogo, Biryogo, Nyarugenge, Nyarugenge": village up to district. */
  place: string;
  arrangement: LivingArrangement;
  rentRwf: number | null;
  foundOnPlatform: boolean;
  updatedAt: string;
}

export interface MyStudies {
  school: School | null;
  programme: string | null;
  homes: StudentHome[];
}

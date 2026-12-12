import { z } from 'zod';

/**
 * Times are stored in UTC and always shown in Kigali time. Rwanda is UTC+2 all year (no daylight
 * saving), so the conversion is a fixed two hours wherever the server or the browser is.
 */
export const KIGALI_TIME_ZONE = 'Africa/Kigali';
const KIGALI_OFFSET_MS = 2 * 60 * 60 * 1000;

/** A viewing lasts 30 minutes and starts on the hour or half hour, between 8:00 and 17:30. */
export const VIEWING_MINUTES = 30;
export const VIEWING_TIMES = Array.from({ length: 20 }, (_, index) => {
  const minutes = 8 * 60 + index * VIEWING_MINUTES;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
});
/** How far ahead a viewing can be booked, in days. */
export const VIEWING_DAYS_AHEAD = 60;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** A real calendar day written as YYYY-MM-DD. */
export function isCalendarDate(value: string): boolean {
  if (!DATE_PATTERN.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export const dateOnlySchema = z
  .string({ error: 'Please choose a date.' })
  .refine(isCalendarDate, 'Please choose a date.');

export const viewingTimeSchema = z
  .string({ error: 'Please choose a time.' })
  .refine((value) => VIEWING_TIMES.includes(value), 'Please choose a time from the list.');

/** The moment a Kigali date and time ("2026-12-14", "09:30") happens. */
export function kigaliMoment(date: string, time: string): Date {
  const utc = new Date(`${date}T${time}:00Z`);
  return new Date(utc.getTime() - KIGALI_OFFSET_MS);
}

/** The Kigali date and time of a moment. */
export function kigaliParts(moment: Date | string): { date: string; time: string } {
  const shifted = new Date(new Date(moment).getTime() + KIGALI_OFFSET_MS).toISOString();
  return { date: shifted.slice(0, 10), time: shifted.slice(11, 16) };
}

/** Today's date in Kigali. */
export const kigaliToday = (now = new Date()) => kigaliParts(now).date;

/** A Kigali date `days` after `date`. */
export function addDays(date: string, days: number): string {
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
}

/** Why a viewing time cannot be booked, or null if it can. */
export function viewingTimeProblem(startsAt: Date, now = new Date()): string | null {
  if (startsAt.getTime() <= now.getTime() + 60 * 60 * 1000) {
    return 'Choose a time at least one hour from now.';
  }
  const last = kigaliMoment(addDays(kigaliToday(now), VIEWING_DAYS_AHEAD), '23:59');
  if (startsAt.getTime() > last.getTime()) {
    return `Choose a date within the next ${VIEWING_DAYS_AHEAD} days.`;
  }
  return null;
}

import type { AdminSettings, PublicSettings } from '@urcst/shared';
import { prisma } from '../db';

const ONLY_ROW = 1;

/** The settings row, created with its defaults the first time anyone asks. */
export function loadSettings() {
  return prisma.platformSettings.upsert({
    where: { id: ONLY_ROW },
    create: { id: ONLY_ROW },
    update: {},
    include: { updatedBy: { select: { fullName: true } } },
  });
}

type SettingsRow = Awaited<ReturnType<typeof loadSettings>>;

export function toPublicSettings(row: SettingsRow): PublicSettings {
  return {
    supportEmail: row.supportEmail,
    supportPhone: row.supportPhone,
    announcement:
      row.announcementOn && row.announcementText
        ? { text: row.announcementText, tone: row.announcementTone }
        : null,
  };
}

export function toAdminSettings(row: SettingsRow): AdminSettings {
  return {
    supportEmail: row.supportEmail,
    supportPhone: row.supportPhone ?? '',
    announcementOn: row.announcementOn,
    announcementText: row.announcementText,
    announcementTone: row.announcementTone,
    updatedAt: row.updatedAt.toISOString(),
    updatedBy: row.updatedBy?.fullName ?? null,
  };
}

export { ONLY_ROW };

import { z } from 'zod';
import { emailSchema, hasEnoughDigits } from './auth';

export const ANNOUNCEMENT_TONES = ['INFO', 'WARNING'] as const;
export const announcementToneSchema = z.enum(ANNOUNCEMENT_TONES);
export type AnnouncementTone = z.infer<typeof announcementToneSchema>;

export const ANNOUNCEMENT_TONE_LABELS: Record<AnnouncementTone, string> = {
  INFO: 'Information',
  WARNING: 'Warning',
};

const PHONE_MESSAGE = 'Enter a phone number with at least 9 digits, e.g. 788 000 000.';
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use ${max.toLocaleString('en-US')} characters or fewer.`);

/** Everything an administrator can change on the Settings page. */
export const platformSettingsSchema = z
  .object({
    supportEmail: emailSchema,
    supportPhone: optionalText(30).refine(
      (value) => value === '' || hasEnoughDigits(value),
      PHONE_MESSAGE,
    ),
    announcementOn: z.boolean(),
    announcementText: optionalText(300),
    announcementTone: announcementToneSchema,
  })
  .superRefine((value, ctx) => {
    if (value.announcementOn && !value.announcementText) {
      ctx.addIssue({
        code: 'custom',
        path: ['announcementText'],
        message: 'Write the announcement, or turn it off.',
      });
    }
  });
export type PlatformSettingsInput = z.input<typeof platformSettingsSchema>;
export type PlatformSettingsValues = z.infer<typeof platformSettingsSchema>;

/** What every visitor gets: the banner, if it is on, and how to reach support. */
export interface PublicSettings {
  supportEmail: string;
  supportPhone: string | null;
  announcement: { text: string; tone: AnnouncementTone } | null;
}

export interface AdminSettings extends PlatformSettingsValues {
  updatedAt: string;
  updatedBy: string | null;
}

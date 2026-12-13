import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string({ error: 'Copy apps/api/.env.example to apps/api/.env.' }).min(1),
  JWT_SECRET: z
    .string({ error: 'Copy apps/api/.env.example to apps/api/.env.' })
    .min(32, 'Use at least 32 random characters.'),
  WEB_ORIGIN: z.url().default('http://localhost:5173'),
  // Optional. Turns on Sign in with Google.
  GOOGLE_CLIENT_ID: z.string().optional(),
  // Optional. Real email through SMTP (for Gmail: smtp.gmail.com, 465, an App Password).
  // Without them, emails are printed to the API console.
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().default(465),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  MAIL_FROM: z.string().optional(),
  // How many proxies sit in front of the API (Vercel and Render in production), so rate limits
  // see each visitor's own address. 0 when the API is reached directly.
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  // Optional. Cloudflare R2 for photos and private documents. Without them, files are kept in
  // apps/api/uploads and apps/api/private.
  R2_ACCOUNT_ID: z.string().optional(),
  R2_ACCESS_KEY_ID: z.string().optional(),
  R2_SECRET_ACCESS_KEY: z.string().optional(),
  R2_PUBLIC_BUCKET: z.string().optional(),
  R2_PUBLIC_URL: z.url().or(z.literal('')).optional(),
  R2_PRIVATE_BUCKET: z.string().optional(),
});

const result = envSchema.safeParse(process.env);

if (!result.success) {
  const problems = result.error.issues.map(
    (issue) => `  ${issue.path.join('.')}: ${issue.message}`,
  );
  throw new Error(`The API settings are not valid:\n${problems.join('\n')}`);
}

export const env = result.data;

import { createApp } from './app';
import { prisma } from './db';
import { env } from './env';
import { startEmailOutbox } from './lib/emailOutbox';
import { consoleMailer, createMailer } from './lib/mailer';
import { r2Client, r2PrivateStorage, r2Storage } from './lib/r2';
import { startViewingReminders } from './lib/viewingReminders';

try {
  // Connecting first takes about 2 seconds, so the first login does not have to wait for it.
  await prisma.$connect();
} catch {
  console.error('Could not reach the database. Start it with: docker compose up -d db');
}

const mailer = createMailer();
startEmailOutbox(mailer);
startViewingReminders();
console.log(
  mailer === consoleMailer
    ? 'Emails are printed here. Set SMTP_HOST, SMTP_USER and SMTP_PASS in apps/api/.env to send real email.'
    : `Emails are sent through ${env.SMTP_HOST}.`,
);

function cloudStorage() {
  const {
    R2_ACCOUNT_ID: accountId,
    R2_ACCESS_KEY_ID: accessKeyId,
    R2_SECRET_ACCESS_KEY: secretAccessKey,
    R2_PUBLIC_BUCKET: publicBucket,
    R2_PUBLIC_URL: publicUrl,
    R2_PRIVATE_BUCKET: privateBucket,
  } = env;
  if (
    !accountId ||
    !accessKeyId ||
    !secretAccessKey ||
    !publicBucket ||
    !publicUrl ||
    !privateBucket
  ) {
    console.log('Files are kept in apps/api/uploads and apps/api/private.');
    return {};
  }
  const client = r2Client({ accountId, accessKeyId, secretAccessKey });
  console.log('Files are kept in Cloudflare R2.');
  return {
    storage: r2Storage(client, publicBucket, publicUrl),
    privateStorage: r2PrivateStorage(client, privateBucket),
  };
}

createApp({ mailer, ...cloudStorage() }).listen(env.PORT, () => {
  console.log(`API listening on port ${env.PORT}`);
});

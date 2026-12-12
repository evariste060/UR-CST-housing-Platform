import { createApp } from './app';
import { prisma } from './db';
import { env } from './env';
import { startEmailOutbox } from './lib/emailOutbox';
import { consoleMailer, createMailer } from './lib/mailer';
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

createApp({ mailer }).listen(env.PORT, () => {
  console.log(`API listening on http://localhost:${env.PORT}`);
});

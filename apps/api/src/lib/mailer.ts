import { SUPPORT_TOPIC_LABELS, type SupportMessageInput } from '@urcst/shared';
import nodemailer from 'nodemailer';
import { env } from '../env';
import { loadSettings } from './settings';

export interface Mailer {
  sendPasswordReset(to: string, resetLink: string): Promise<void>;
  /** Sends a Contact support message to the support team. */
  sendSupportMessage(message: SupportMessageInput): Promise<void>;
  /** Sends an administrator's answer to whoever wrote to support. */
  sendSupportReply(reply: SupportReplyEmail): Promise<void>;
  /** The email copy of an in-app notification. */
  sendNotification(notice: NotificationEmail): Promise<void>;
}

export interface SupportReplyEmail {
  to: string;
  name: string;
  topic: string;
  original: string;
  reply: string;
}

export interface NotificationEmail {
  to: string;
  name: string;
  text: string;
  /** A page in the web app, such as /properties/abc. */
  link: string;
}

const SITE = 'UR-CST Student Housing';

/** Used when no email service is set up: everything is printed to the API console. */
export const consoleMailer: Mailer = {
  async sendPasswordReset(to, resetLink) {
    console.log(`Password reset link for ${to}:\n${resetLink}`);
  },
  async sendSupportMessage({ name, email, topic, message }) {
    console.log(
      `Support message from ${name} <${email}> about ${SUPPORT_TOPIC_LABELS[topic]}:\n${message}`,
    );
  },
  async sendSupportReply({ to, name, topic, reply }) {
    console.log(`Support reply to ${name} <${to}> about ${topic}:\n${reply}`);
  },
  async sendNotification({ to, text, link }) {
    console.log(`Notification email to ${to}: ${text} (${link})`);
  },
};

// ----- Email layout -----

const escape = (value: string) => value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const paragraphs = (value: string) =>
  escape(value)
    .split(/\n{2,}/)
    .map((part) => `<p style="margin:0 0 16px">${part.replace(/\n/g, '<br>')}</p>`)
    .join('');

export interface Email {
  subject: string;
  /** Plain text, for mail apps that do not show HTML. */
  text: string;
  html: string;
}

/** One simple, readable layout: 16px text, a clear button and a footer that says why it came. */
function layout({
  heading,
  body,
  button,
  footer,
}: {
  heading: string;
  body: string;
  button?: { label: string; url: string };
  footer: string;
}) {
  const action = button
    ? `<p style="margin:24px 0"><a href="${escape(button.url)}" style="display:inline-block;background:#1d4ed8;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:8px">${escape(button.label)}</a></p>`
    : '';
  return `<!DOCTYPE html><html><body style="margin:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#0f172a">
<div style="max-width:560px;margin:0 auto;padding:24px">
<p style="margin:0 0 16px;font-weight:700;color:#1d4ed8">${SITE}</p>
<div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:24px">
<h1 style="margin:0 0 16px;font-size:20px">${escape(heading)}</h1>
${body}${action}
</div>
<p style="margin:16px 0 0;font-size:14px;color:#475569">${escape(footer)}</p>
</div></body></html>`;
}

const url = (path: string) => new URL(path, env.WEB_ORIGIN).toString();

export function passwordResetEmail(resetLink: string): Email {
  const intro =
    'Someone asked to reset the password for your account. The link works once, for 1 hour.';
  const footer = 'If you did not ask for this, ignore this email. Your password stays the same.';
  return {
    subject: `Reset your ${SITE} password`,
    text: `${intro}\n\nReset your password: ${resetLink}\n\n${footer}`,
    html: layout({
      heading: 'Reset your password',
      body: paragraphs(intro),
      button: { label: 'Reset password', url: resetLink },
      footer,
    }),
  };
}

export function supportMessageEmail({ name, email, topic, message }: SupportMessageInput): Email {
  const about = SUPPORT_TOPIC_LABELS[topic];
  return {
    subject: `Support: ${about} (from ${name})`,
    text: `${name} <${email}> wrote about ${about}:\n\n${message}\n\nAnswer it on the admin Support page: ${url('/admin/support')}`,
    html: layout({
      heading: `New support message: ${about}`,
      body: `<p style="margin:0 0 16px"><b>${escape(name)}</b> &lt;${escape(email)}&gt; wrote:</p>${paragraphs(message)}`,
      button: { label: 'Open the Support page', url: url('/admin/support') },
      footer:
        'Replying to this email writes to the sender directly. Replies sent from the Support page are saved there.',
    }),
  };
}

export function supportReplyEmail({ name, topic, original, reply }: SupportReplyEmail): Email {
  return {
    subject: `Re: your message about ${topic.toLowerCase()}`,
    text: `Hello ${name},\n\n${reply}\n\n${SITE} support\n\nYour message:\n${original}`,
    html: layout({
      heading: `Hello ${name},`,
      body: `${paragraphs(reply)}<p style="margin:0 0 16px">${SITE} support</p><div style="border-left:3px solid #cbd5e1;padding-left:12px;color:#475569"><p style="margin:0 0 8px;font-weight:600">Your message</p>${paragraphs(original)}</div>`,
      footer: 'You can reply to this email if you need more help.',
    }),
  };
}

export function notificationEmail({ name, text, link }: NotificationEmail): Email {
  const page = url(link);
  const footer = `You get these emails because you have an account on ${SITE}. To stop them, turn off "Email notifications" in My account.`;
  return {
    subject: text.length > 90 ? `${text.slice(0, 87)}…` : text,
    text: `Hello ${name},\n\n${text}\n\nOpen it: ${page}\n\n${footer}`,
    html: layout({
      heading: `Hello ${name},`,
      body: paragraphs(text),
      button: { label: 'Open in UR-CST Housing', url: page },
      footer,
    }),
  };
}

// ----- Real email -----

export interface SmtpSettings {
  host: string;
  port: number;
  user: string;
  pass: string;
  from: string;
}

/** Sends real email through SMTP, such as Gmail (smtp.gmail.com, port 465, an App Password). */
export function smtpMailer(settings: SmtpSettings): Mailer {
  const transport = nodemailer.createTransport({
    host: settings.host,
    port: settings.port,
    secure: settings.port === 465,
    auth: { user: settings.user, pass: settings.pass },
  });
  const from = { name: SITE, address: settings.from };
  const send = async (to: string, email: Email, replyTo?: string) => {
    await transport.sendMail({ from, to, replyTo, ...email });
  };

  return {
    sendPasswordReset: (to, link) => send(to, passwordResetEmail(link)),
    async sendSupportMessage(message) {
      // Goes to the support email an administrator set on the Settings page.
      const { supportEmail } = await loadSettings();
      await send(supportEmail, supportMessageEmail(message), message.email);
    },
    async sendSupportReply(reply) {
      const { supportEmail } = await loadSettings();
      await send(reply.to, supportReplyEmail(reply), supportEmail);
    },
    sendNotification: (notice) => send(notice.to, notificationEmail(notice)),
  };
}

/** Real email when SMTP is set in .env, otherwise the console. */
export function createMailer(): Mailer {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM } = env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) return consoleMailer;
  return smtpMailer({
    host: SMTP_HOST,
    port: SMTP_PORT,
    user: SMTP_USER,
    // Gmail shows App Passwords in groups of four; the spaces are not part of it.
    pass: SMTP_PASS.replace(/\s/g, ''),
    from: MAIL_FROM || SMTP_USER,
  });
}

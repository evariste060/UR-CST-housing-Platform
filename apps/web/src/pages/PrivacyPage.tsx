import { Link } from 'react-router-dom';
import { usePublicSettings } from '../lib/settings';
import { t, tNode } from '../i18n';

interface PrivacySection {
  id: string;
  title: string;
  paragraphs: string[];
  points?: string[];
}

const SECTIONS: PrivacySection[] = [
  {
    id: 'collect',
    title: 'What we collect',
    paragraphs: ['We only keep what the platform needs to work:'],
    points: [
      'Your account: full name, email address, phone number (if you give one), your role and a scrambled copy of your password. We never store your password itself.',
      'Listings: the details, location pin and photos a landlord publishes.',
      'Activity: properties you save, searches, viewing requests, messages to landlords, reviews, reports and messages to support.',
      'Display settings and your saved list on this device are kept in your browser, not on our server.',
    ],
  },
  {
    id: 'google',
    title: 'Signing in with Google',
    paragraphs: [
      'If you choose Continue with Google, Google shares your name, email address and Google account ID with us. We use them only to create your account and sign you in. We do not see your Google password, and we do not read your Gmail, contacts, Drive or any other Google data.',
      'Our use of information received from Google follows the Google API Services User Data Policy, including its Limited Use requirements.',
    ],
  },
  {
    id: 'use',
    title: 'How we use it',
    paragraphs: [
      'To run your account, show listings, pass your messages to the landlord you contact, send notifications you asked for (for example a password reset link or a reply to your inquiry), and let administrators review listings and handle reports.',
      'We do not sell your information, show advertising, or share it with anyone for marketing.',
    ],
  },
  {
    id: 'share',
    title: 'Who can see it',
    paragraphs: [],
    points: [
      "Landlords' phone numbers are shown only on their listings.",
      'Your messages are visible only to the landlord you contact and to administrators handling a report.',
      'Administrators can see account details to keep the platform safe.',
      'The platform is hosted by service providers (Vercel, Render, Neon and Cloudflare) that store the data for us and may not use it for anything else.',
    ],
  },
  {
    id: 'cookies',
    title: 'Cookies',
    paragraphs: [
      'We use one cookie to keep you signed in. There are no advertising or tracking cookies.',
    ],
  },
  {
    id: 'rights',
    title: 'Keeping or deleting your data',
    paragraphs: [
      'You can change your name, phone number and password on My account. To delete your account and the information linked to it, contact support from the email address on your account. We delete it within 30 days.',
    ],
  },
];

export function PrivacyPage() {
  const { data } = usePublicSettings();

  return (
    <main className="page" id="main">
      <div className="page-head">
        <div>
          <h1 className="t-page">{t('Privacy policy')}</h1>
          <p className="muted m-0">{t('Last updated: 13 December 2026')}</p>
        </div>
      </div>
      <div className="flex max-w-3xl flex-col gap-8">
        <p className="m-0">
          {t(
            'UR-CST Housing helps University of Rwanda, College of Science and Technology students find accommodation near campus. This page explains what information we keep, why, and what you can do about it.',
          )}
        </p>
        {SECTIONS.map(({ id, title, paragraphs, points }) => (
          <section key={id} aria-labelledby={`${id}-h`} className="flex flex-col gap-3">
            <h2 className="t-section m-0" id={`${id}-h`}>
              {tNode(title)}
            </h2>
            {paragraphs.map((text) => (
              <p className="m-0" key={text}>
                {tNode(text)}
              </p>
            ))}
            {points && (
              <ul className="m-0 flex flex-col gap-2 pl-6">
                {points.map((text) => (
                  <li key={text}>{tNode(text)}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
        <section aria-labelledby="contact-h" className="flex flex-col gap-3">
          <h2 className="t-section m-0" id="contact-h">
            {t('Contact')}
          </h2>
          <p className="m-0">
            {t('Questions about your information? Write to')}{' '}
            {data ? (
              <a className="font-semibold break-all text-blue" href={`mailto:${data.supportEmail}`}>
                {tNode(data.supportEmail)}
              </a>
            ) : (
              <Link className="font-semibold text-blue" to="/help">
                {t('Help & support')}
              </Link>
            )}
          </p>
        </section>
      </div>
    </main>
  );
}

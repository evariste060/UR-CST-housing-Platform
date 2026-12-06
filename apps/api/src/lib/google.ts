import { OAuth2Client } from 'google-auth-library';
import { env } from '../env';
import { AppError } from './errors';

export interface GoogleProfile {
  googleId: string;
  email: string;
  fullName: string;
}

/** Checks a Google ID token and returns who it belongs to. Tests swap in their own. */
export type GoogleVerifier = (credential: string) => Promise<GoogleProfile>;

const notAvailable = () =>
  new AppError(
    503,
    'GOOGLE_NOT_SET_UP',
    'Google sign-in is not available. Use your email and password.',
  );

const notAccepted = () =>
  new AppError(401, 'GOOGLE_NOT_ACCEPTED', 'Google sign-in did not work. Please try again.');

export function googleVerifier(clientId = env.GOOGLE_CLIENT_ID): GoogleVerifier {
  const client = clientId ? new OAuth2Client(clientId) : null;
  return async (credential) => {
    if (!client || !clientId) throw notAvailable();
    const ticket = await client
      .verifyIdToken({ idToken: credential, audience: clientId })
      .catch(() => {
        throw notAccepted();
      });
    const payload = ticket.getPayload();
    // Only an address Google has confirmed may sign in to an account with that address.
    if (!payload?.sub || !payload.email || !payload.email_verified) throw notAccepted();
    return {
      googleId: payload.sub,
      email: payload.email.toLowerCase(),
      fullName: payload.name?.trim() || payload.email.split('@')[0] || 'Google user',
    };
  };
}

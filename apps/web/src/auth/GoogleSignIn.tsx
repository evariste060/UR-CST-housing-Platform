import { googleAuthSchema, toFieldErrors, type GoogleAuthResponse } from '@urcst/shared';
import { useState, type FormEvent } from 'react';
import { Button } from '../components/Button';
import { ChoiceField } from '../components/ChoiceCards';
import { Field } from '../components/Field';
import { Modal } from '../components/Modal';
import { useToast } from '../components/Toast';
import { ApiError, api } from '../lib/api';
import { useAuth } from './useAuth';
import { t, tNode } from '../i18n';

type AccountType = 'STUDENT' | 'LANDLORD';

const CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() ?? '';
const CHANNEL = 'urcst-google-sign-in';
const CANCELLED = 'cancelled';
const BLOCKED =
  'Your browser blocked the Google window. Allow pop-ups for this site and try again.';
const FAILED = 'Google sign-in did not work. Please try again.';

export const hasGoogleSignIn = () => CLIENT_ID !== '';

/** The page Google returns to. Add it under "Authorised redirect URIs" in Google Cloud. */
export const googleRedirectUri = () => `${window.location.origin}/google-callback.html`;

function randomText() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function nonceOf(idToken: string): unknown {
  try {
    const part = idToken.split('.')[1]?.replace(/-/g, '+').replace(/_/g, '/') ?? '';
    return (JSON.parse(atob(part)) as { nonce?: unknown }).nonce;
  } catch {
    return undefined;
  }
}

interface CallbackMessage {
  type?: string;
  state?: string | null;
  idToken?: string | null;
  error?: string | null;
}

/**
 * Opens Google's account chooser in a small window and resolves with the Google ID token.
 * Our own button starts it, so the button never changes into Google's personalised
 * "Continue as …" version. The answer comes back from google-callback.html.
 */
function askGoogle(): Promise<string> {
  const state = randomText();
  const nonce = randomText();
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: googleRedirectUri(),
    response_type: 'id_token',
    scope: 'openid email profile',
    prompt: 'select_account',
    state,
    nonce,
  }).toString();

  const width = 500;
  const height = 640;
  const left = Math.round(window.screenX + (window.outerWidth - width) / 2);
  const top = Math.round(window.screenY + (window.outerHeight - height) / 2);
  const popup = window.open(
    url.toString(),
    'urcst-google',
    `popup,width=${width},height=${height},left=${left},top=${top}`,
  );

  return new Promise((resolve, reject) => {
    if (!popup) {
      reject(new Error(BLOCKED));
      return;
    }
    // A broadcast channel still works after Google's pages cut the link to the opener.
    const channel = new BroadcastChannel(CHANNEL);
    const timer = window.setTimeout(() => finish(() => reject(new Error(CANCELLED))), 10 * 60_000);
    function finish(settle: () => void) {
      window.clearTimeout(timer);
      channel.close();
      settle();
    }
    channel.onmessage = ({ data }: MessageEvent<CallbackMessage>) => {
      if (data?.type !== CHANNEL || data.state !== state) return;
      if (data.idToken && nonceOf(data.idToken) === nonce) {
        const idToken = data.idToken;
        finish(() => resolve(idToken));
      } else {
        const reason = data.error === 'access_denied' ? CANCELLED : FAILED;
        finish(() => reject(new Error(reason)));
      }
    };
  });
}

/** Google's four-colour "G", as its sign-in button guidelines ask. */
function GoogleMark() {
  return (
    <svg className="size-5 flex-none" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

const ACCOUNT_TYPES = [
  {
    value: 'STUDENT' as const,
    icon: 'user' as const,
    title: 'I am a Student',
    description: 'Find, save and compare rooms near UR-CST.',
  },
  {
    value: 'LANDLORD' as const,
    icon: 'building' as const,
    title: 'I am a Landlord',
    description: 'List rooms and answer student questions.',
  },
];

/** Shown once, to a person new to the platform, before their account is created. */
function FinishAccount({
  person,
  role: startRole,
  busy,
  onFinish,
  onCancel,
}: {
  person: { fullName: string; email: string };
  role?: AccountType;
  busy: boolean;
  onFinish: (role: AccountType, phone: string) => Promise<Record<string, string>>;
  onCancel: () => void;
}) {
  const [role, setRole] = useState<AccountType | undefined>(startRole);
  const [phone, setPhone] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    const found: Record<string, string> = {};
    if (!role) found.role = 'Please choose an account type.';
    const digits = phone.replace(/\D/g, '').length;
    if (role === 'LANDLORD' && !phone.trim()) {
      found.phone = 'Please enter a phone number so students can reach you.';
    } else if (phone.trim() && digits < 9) {
      found.phone = 'Enter a phone number with at least 9 digits, e.g. 0788 000 000.';
    }
    setErrors(found);
    if (Object.keys(found).length > 0 || !role) {
      document.getElementById(found.role ? 'g-role' : 'g-phone')?.focus();
      return;
    }
    setErrors(await onFinish(role, phone));
  }

  return (
    <Modal
      wide
      title={t('Finish creating your account')}
      icon="user"
      onClose={onCancel}
      footer={
        <>
          <Button variant="secondary" onClick={onCancel}>
            {t('Cancel')}
          </Button>
          <Button icon="check" disabled={busy} onClick={() => void submit()}>
            {t('Create Account')}
          </Button>
        </>
      }
    >
      <form className="flex flex-col gap-4" noValidate onSubmit={(event) => void submit(event)}>
        <p className="m-0 text-ink">
          {t('Signed in with Google as')} <b>{tNode(person.fullName)}</b> ({tNode(person.email)}).
        </p>
        <div id="g-role" tabIndex={-1}>
          <ChoiceField
            label={t('How would you like to use the platform?')}
            value={role}
            options={ACCOUNT_TYPES}
            onChoose={(value) => {
              setRole(value);
              setErrors({});
            }}
            required
            error={errors.role}
          />
        </div>
        <Field
          id="g-phone"
          label={role === 'LANDLORD' ? t('Phone number') : t('Phone number (optional)')}
          type="tel"
          value={phone}
          onChange={setPhone}
          placeholder="e.g. 0788 000 000"
          autoComplete="tel"
          inputMode="tel"
          required={role === 'LANDLORD'}
          error={errors.phone}
          help={
            role === 'LANDLORD'
              ? t('Students use it to contact you about your rooms.')
              : t('Landlords can call you back on it.')
          }
        />
        <p className="t-support m-0">
          {t('By creating an account you accept the Terms of Use and the Privacy notice.')}
        </p>
      </form>
    </Modal>
  );
}

/**
 * "Continue with Google". Signs in an existing student or landlord straight away. A new person
 * chooses student or landlord first (landlords add a phone). Hidden when no client ID is set.
 */
export function GoogleSignIn({
  mode,
  role,
  remember,
  onError,
}: {
  mode: 'login' | 'signup';
  /** Already chosen on the Sign up page. */
  role?: AccountType;
  remember?: boolean;
  onError: (message: string) => void;
}) {
  const { setUser } = useAuth();
  const toast = useToast();
  const [pending, setPending] = useState<{
    credential: string;
    person: { fullName: string; email: string };
  } | null>(null);
  const [busy, setBusy] = useState(false);

  function signedIn(result: GoogleAuthResponse, created: boolean) {
    if (!('user' in result)) return false;
    const first = result.user.fullName.split(' ')[0];
    toast(
      created
        ? t('Account created. Welcome, {p0}!', { p0: first })
        : t('Signed in as {fullName}.', { fullName: result.user.fullName }),
    );
    // GuestOnly sends the user to their home page once this is set.
    setUser(result.user);
    return true;
  }

  async function start() {
    onError('');
    let credential: string;
    try {
      credential = await askGoogle();
    } catch (error) {
      const message = error instanceof Error ? error.message : FAILED;
      if (message !== CANCELLED) onError(message);
      return;
    }
    setBusy(true);
    try {
      const result = await api.googleAuth({ credential, remember, role });
      if (signedIn(result, false)) return;
      if ('needsAccount' in result) {
        setPending({ credential, person: { fullName: result.fullName, email: result.email } });
      }
    } catch (error) {
      onError(error instanceof ApiError ? error.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function finish(chosen: AccountType, phone: string) {
    if (!pending) return {};
    const input = googleAuthSchema.safeParse({
      credential: pending.credential,
      remember,
      role: chosen,
      phone,
    });
    if (!input.success) return toFieldErrors(input.error);
    setBusy(true);
    try {
      const result = await api.googleAuth(input.data);
      if (signedIn(result, true)) setPending(null);
      return {};
    } catch (error) {
      if (error instanceof ApiError && Object.keys(error.fields).length > 0) return error.fields;
      setPending(null);
      onError(error instanceof ApiError ? error.message : 'Please try again.');
      return {};
    } finally {
      setBusy(false);
    }
  }

  if (!hasGoogleSignIn()) return null;

  return (
    <div className="flex flex-col gap-4">
      <button
        type="button"
        className="inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-3 rounded-full border border-line-strong bg-card px-5 text-base font-semibold text-ink transition-colors duration-150 hover:border-blue hover:bg-blue-50 disabled:cursor-wait disabled:opacity-60 high-contrast:border-2"
        disabled={busy}
        aria-busy={busy || undefined}
        onClick={() => void start()}
      >
        <GoogleMark />
        {mode === 'signup' ? t('Sign up with Google') : t('Continue with Google')}
      </button>
      <div className="flex items-center gap-3 text-sm text-muted" aria-hidden="true">
        <span className="h-px flex-1 bg-line" />
        {t('or with your email')}
        <span className="h-px flex-1 bg-line" />
      </div>
      {pending && (
        <FinishAccount
          person={pending.person}
          role={role}
          busy={busy}
          onFinish={finish}
          onCancel={() => setPending(null)}
        />
      )}
    </div>
  );
}

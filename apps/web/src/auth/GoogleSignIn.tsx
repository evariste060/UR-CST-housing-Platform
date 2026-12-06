import { googleAuthSchema, toFieldErrors, type GoogleAuthResponse } from '@urcst/shared';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '../components/Button';
import { ChoiceField } from '../components/ChoiceCards';
import { Field } from '../components/Field';
import { Icon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { useToast } from '../components/Toast';
import { ApiError, api } from '../lib/api';
import { useAuth } from './useAuth';
import { t, tNode } from '../i18n';

type AccountType = 'STUDENT' | 'LANDLORD';

const CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() ?? '';
const SCRIPT_SRC = 'https://accounts.google.com/gsi/client';

/** The small part of Google Identity Services this page uses. */
interface GoogleIdentity {
  accounts: {
    id: {
      initialize(options: {
        client_id: string;
        callback: (response: { credential: string }) => void;
        ux_mode?: 'popup';
      }): void;
      renderButton(parent: HTMLElement, options: Record<string, string | number>): void;
    };
  };
}

declare global {
  interface Window {
    google?: GoogleIdentity;
  }
}

export const hasGoogleSignIn = () => CLIENT_ID !== '';

let loading: Promise<GoogleIdentity> | null = null;

function loadGoogle(): Promise<GoogleIdentity> {
  if (window.google) return Promise.resolve(window.google);
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT_SRC;
    script.async = true;
    script.onload = () => (window.google ? resolve(window.google) : reject(new Error('no google')));
    script.onerror = () => {
      loading = null;
      reject(new Error('Google sign-in could not load.'));
    };
    document.head.appendChild(script);
  });
  return loading;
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
  const slot = useRef<HTMLDivElement>(null);
  const [pending, setPending] = useState<{
    credential: string;
    person: { fullName: string; email: string };
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  // The Google callback is set once, so it reads the latest props through a ref.
  const latest = useRef({ role, remember, onError });
  useEffect(() => {
    latest.current = { role, remember, onError };
  });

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

  useEffect(() => {
    if (!hasGoogleSignIn()) return;
    let cancelled = false;
    loadGoogle()
      .then((google) => {
        if (cancelled || !slot.current) return;
        google.accounts.id.initialize({
          client_id: CLIENT_ID,
          ux_mode: 'popup',
          callback: ({ credential }) => {
            const { role: chosen, remember: keep, onError: report } = latest.current;
            report('');
            setBusy(true);
            api
              .googleAuth({ credential, remember: keep, role: chosen })
              .then((result) => {
                if (signedIn(result, false)) return;
                if ('needsAccount' in result) {
                  setPending({
                    credential,
                    person: { fullName: result.fullName, email: result.email },
                  });
                }
              })
              .catch((error: unknown) =>
                report(error instanceof ApiError ? error.message : 'Please try again.'),
              )
              .finally(() => setBusy(false));
          },
        });
        google.accounts.id.renderButton(slot.current, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          shape: 'pill',
          text: mode === 'signup' ? 'signup_with' : 'continue_with',
          logo_alignment: 'center',
          width: Math.min(slot.current.offsetWidth || 400, 400),
        });
      })
      .catch(() => !cancelled && setUnavailable(true));
    return () => {
      cancelled = true;
    };
    // signedIn only uses stable setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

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
      {unavailable ? (
        <p className="notice m-0!">
          <Icon name="info" />
          <span>{t('Google sign-in could not load. Use your email and password instead.')}</span>
        </p>
      ) : (
        <div
          ref={slot}
          className="flex min-h-11 w-full justify-center"
          aria-busy={busy || undefined}
          aria-label={mode === 'signup' ? t('Sign up with Google') : t('Continue with Google')}
          role="group"
        />
      )}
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

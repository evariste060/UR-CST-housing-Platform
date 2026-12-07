import { registerSchema, toFieldErrors } from '@urcst/shared';
import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { GoogleSignIn } from '../auth/GoogleSignIn';
import { useAuth } from '../auth/useAuth';
import { AuthCard } from '../components/AuthCard';
import { ChoiceCards } from '../components/ChoiceCards';
import { Field } from '../components/Field';
import { Icon } from '../components/Icon';
import { InfoDialog, type InfoTopic } from '../components/Modal';
import { PasswordField } from '../components/PasswordField';
import { useToast } from '../components/Toast';
import { ApiError, api } from '../lib/api';
import { useFocusFirstError } from '../lib/useFocusFirstError';
import { buttonClass } from '../components/Button';
import { t, tNode } from '../i18n';

type AccountType = 'STUDENT' | 'LANDLORD';

const ACCOUNT_CHOICES = [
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

function Footer({ state }: { state: unknown }) {
  return (
    <>
      {t('Already have an account?')}{' '}
      <Link className="font-semibold" to="/login" state={state}>
        {t('Log in')}
      </Link>
    </>
  );
}

function RegisterForm({
  role,
  onBack,
  footer,
}: {
  role: AccountType;
  onBack: () => void;
  footer: ReactNode;
}) {
  const { setUser } = useAuth();
  const toast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [terms, setTerms] = useState(false);
  const [info, setInfo] = useState<InfoTopic | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  const isLandlord = role === 'LANDLORD';

  useFocusFirstError(formRef, errors);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError('');

    const result = registerSchema.safeParse({ role, fullName, email, phone, password });
    const found = result.success ? {} : toFieldErrors(result.error);

    if (!found.password && confirmPassword !== password) {
      found.confirmPassword = 'Passwords do not match.';
    }
    if (!terms) found.terms = 'Please accept the terms to continue.';

    setErrors(found);
    if (!result.success || Object.keys(found).length > 0) return;

    setBusy(true);
    try {
      const { user } = await api.register(result.data);
      toast(t('Account created. Welcome, {p0}!', { p0: user.fullName.split(' ')[0] }));
      // GuestOnly sends the user to their home page once this is set.
      setUser(user);
    } catch (error) {
      if (error instanceof ApiError && Object.keys(error.fields).length > 0) {
        setErrors(error.fields);
      } else {
        setFormError(error instanceof ApiError ? error.message : 'Please try again.');
      }
      setBusy(false);
    }
  }

  return (
    <AuthCard
      title={isLandlord ? t('Create a landlord account') : t('Create a student account')}
      intro={
        isLandlord
          ? t('Students will contact you using the phone number you add here.')
          : t('Use your student email if you have one.')
      }
      footer={footer}
      back={{ label: t('Back to account type'), onClick: onBack }}
    >
      {formError && (
        <div className="notice err mt-5" role="alert">
          <Icon name="alert" />
          <span>{tNode(formError)}</span>
        </div>
      )}

      <div className="mt-6">
        <GoogleSignIn mode="signup" role={role} onError={setFormError} />
      </div>

      <form ref={formRef} className="stack mt-5" onSubmit={handleSubmit} noValidate>
        <Field
          id="register-name"
          label={t('Full name')}
          value={fullName}
          onChange={setFullName}
          placeholder={t('e.g. Aline Mukamana')}
          autoComplete="name"
          required
          error={errors.fullName}
        />
        <Field
          id="register-email"
          label={t('Email address')}
          type="email"
          value={email}
          onChange={setEmail}
          placeholder={t('name@example.com')}
          autoComplete="email"
          required
          error={errors.email}
        />
        <Field
          id="register-phone"
          label={isLandlord ? t('Phone number') : t('Phone number (optional)')}
          type="tel"
          value={phone}
          onChange={setPhone}
          placeholder="e.g. 0788 000 000"
          autoComplete="tel"
          required={isLandlord}
          help={isLandlord ? t('Shown to students on your listings.') : undefined}
          error={errors.phone}
        />
        <PasswordField
          id="register-password"
          label={t('Password')}
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
          help={t('At least 8 characters.')}
          required
          error={errors.password}
        />
        <PasswordField
          id="register-confirm"
          label={t('Confirm password')}
          value={confirmPassword}
          onChange={setConfirmPassword}
          autoComplete="new-password"
          required
          error={errors.confirmPassword}
        />
        <div className={`field${errors.terms ? ' has-error' : ''}`}>
          <label className="check">
            <input
              type="checkbox"
              checked={terms}
              aria-invalid={errors.terms ? true : undefined}
              aria-describedby={errors.terms ? 'register-terms-err' : undefined}
              onChange={(event) => setTerms(event.target.checked)}
            />
            <span>
              {t('I agree to the')}{' '}
              <button type="button" className="link-btn" onClick={() => setInfo('terms')}>
                {t('Terms')}
              </button>{' '}
              {t('and')}{' '}
              <button type="button" className="link-btn" onClick={() => setInfo('privacy')}>
                {t('Privacy')}
              </button>
            </span>
          </label>
          {errors.terms && (
            <p className="err-msg" id="register-terms-err">
              <Icon name="alert" />
              {tNode(errors.terms)}
            </p>
          )}
          {info && <InfoDialog topic={info} onClose={() => setInfo(null)} />}
        </div>
        <button className={buttonClass({ size: 'lg', block: true })} type="submit" disabled={busy}>
          {t('Create Account')}
        </button>
      </form>
    </AuthCard>
  );
}

export function RegisterPage() {
  // The For Landlords menu opens this page with the landlord form already chosen.
  const { state } = useLocation() as { state: { role?: AccountType; from?: string } | null };
  const [role, setRole] = useState<AccountType | null>(state?.role ?? null);

  if (role) {
    return (
      <RegisterForm role={role} onBack={() => setRole(null)} footer={<Footer state={state} />} />
    );
  }

  return (
    <AuthCard
      title={t('Create an account')}
      intro={t('How would you like to use the platform?')}
      footer={<Footer state={state} />}
    >
      <div className="mt-6">
        <ChoiceCards onChoose={setRole} options={ACCOUNT_CHOICES} />
      </div>
    </AuthCard>
  );
}

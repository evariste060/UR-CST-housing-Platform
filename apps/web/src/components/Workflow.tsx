import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import {
  APPLICATION_STATUS_LABELS,
  KIGALI_TIME_ZONE,
  REPORT_STATUS_LABELS,
  REVIEW_STATUS_LABELS,
  VERIFICATION_STATUS_LABELS,
  VIEWING_STATUS_LABELS,
  type ApplicationStatus,
  type PropertyReviewStatus,
  type ReportStatus,
  type VerificationStatus,
  type ViewingStatus,
} from '@urcst/shared';
import { useId, useState, type ReactNode } from 'react';
import { ApiError } from '../lib/api';
import { useRovingRadio } from '../lib/useRovingRadio';
import { locale, t, tNode } from '../i18n';
import { Badge, type BadgeTone } from './Badge';
import { Icon, type IconName } from './Icon';
import { Skeleton } from './StateBlocks';
import { useToast } from './Toast';

type Look = { tone: BadgeTone; icon: IconName };

/** The page title, a line under it, and buttons on the right. */
export function PageHeader({
  title,
  intro,
  actions,
}: {
  title: string;
  intro: string;
  actions?: ReactNode;
}) {
  return (
    <div className="page-head">
      <div>
        <h1 className="t-page">{tNode(title)}</h1>
        <p className="muted m-0">{tNode(intro)}</p>
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

const VIEWING_LOOKS: Record<ViewingStatus, Look> = {
  PENDING: { tone: 'pending', icon: 'clock' },
  CONFIRMED: { tone: 'available', icon: 'check' },
  REJECTED: { tone: 'rejected', icon: 'x' },
  RESCHEDULE_REQUESTED: { tone: 'changes', icon: 'refresh' },
  CANCELLED: { tone: 'occupied', icon: 'x' },
  COMPLETED: { tone: 'approved', icon: 'check' },
  NO_SHOW: { tone: 'neutral', icon: 'alert' },
};

const APPLICATION_LOOKS: Record<ApplicationStatus, Look> = {
  SUBMITTED: { tone: 'new', icon: 'send' },
  UNDER_REVIEW: { tone: 'pending', icon: 'eye' },
  INFO_REQUESTED: { tone: 'changes', icon: 'help' },
  ACCEPTED: { tone: 'available', icon: 'check' },
  REJECTED: { tone: 'rejected', icon: 'x' },
  WITHDRAWN: { tone: 'occupied', icon: 'undo' },
  MOVED_IN: { tone: 'approved', icon: 'home' },
};

const REPORT_LOOKS: Record<ReportStatus, Look> = {
  SUBMITTED: { tone: 'new', icon: 'flag' },
  UNDER_INVESTIGATION: { tone: 'pending', icon: 'search' },
  INFO_REQUIRED: { tone: 'changes', icon: 'help' },
  RESOLVED: { tone: 'available', icon: 'check' },
  DISMISSED: { tone: 'occupied', icon: 'x' },
};

const VERIFICATION_LOOKS: Record<VerificationStatus, Look> = {
  UNVERIFIED: { tone: 'neutral', icon: 'user' },
  PENDING: { tone: 'pending', icon: 'clock' },
  UNDER_REVIEW: { tone: 'pending', icon: 'eye' },
  VERIFIED: { tone: 'approved', icon: 'shieldcheck' },
  REJECTED: { tone: 'rejected', icon: 'x' },
  INFO_REQUIRED: { tone: 'changes', icon: 'help' },
  SUSPENDED: { tone: 'suspended', icon: 'pause' },
};

const REVIEW_LOOKS: Record<PropertyReviewStatus, Look> = {
  PUBLISHED: { tone: 'available', icon: 'check' },
  HIDDEN: { tone: 'pending', icon: 'eyeoff' },
  REMOVED: { tone: 'removed', icon: 'trash' },
  DELETED: { tone: 'occupied', icon: 'trash' },
};

function look<T extends string>(looks: Record<T, Look>, labels: Record<T, string>, status: T) {
  const { tone, icon } = looks[status];
  return (
    <Badge tone={tone} icon={icon}>
      {tNode(labels[status])}
    </Badge>
  );
}

export const ViewingStatusBadge = ({ status }: { status: ViewingStatus }) =>
  look(VIEWING_LOOKS, VIEWING_STATUS_LABELS, status);
export const ApplicationStatusBadge = ({ status }: { status: ApplicationStatus }) =>
  look(APPLICATION_LOOKS, APPLICATION_STATUS_LABELS, status);
export const ReportStatusBadge = ({ status }: { status: ReportStatus }) =>
  look(REPORT_LOOKS, REPORT_STATUS_LABELS, status);
export const VerificationStatusBadge = ({ status }: { status: VerificationStatus }) =>
  look(VERIFICATION_LOOKS, VERIFICATION_STATUS_LABELS, status);
export const ReviewStatusBadge = ({ status }: { status: PropertyReviewStatus }) =>
  look(REVIEW_LOOKS, REVIEW_STATUS_LABELS, status);

/** A moment such as "Mon 14 Dec, 09:30", always in Kigali time. */
export function formatSlot(iso: string) {
  return new Date(iso).toLocaleString(locale(), {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: KIGALI_TIME_ZONE,
  });
}

/** A calendar day such as "Monday 14 December", from "2026-12-14". */
export function formatCalendarDay(date: string, style: 'long' | 'short' = 'long') {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString(locale(), {
    weekday: style,
    day: 'numeric',
    month: style,
    timeZone: 'UTC',
  });
}

const BY_LABELS: Record<string, string> = {
  STUDENT: 'Student',
  LANDLORD: 'Landlord',
  ADMIN: 'Administrator',
  SYSTEM: 'Automatic',
  REPORTER: 'Reporter',
};

export interface TimelineItem {
  label: string;
  note?: string | null;
  by?: string;
  at: string;
  /** Only administrators see these. */
  internal?: boolean;
}

/** What happened, oldest first. */
export function Timeline({ title = 'History', items }: { title?: string; items: TimelineItem[] }) {
  if (items.length === 0) return null;
  return (
    <section className="mt-4">
      <h3 className="mb-2 text-base font-semibold">{tNode(title)}</h3>
      <ol className="m-0 flex list-none flex-col gap-3 border-l-2 border-line p-0 pl-4">
        {items.map((item, index) => (
          <li key={index} className="relative">
            <span
              aria-hidden="true"
              className="absolute top-1.5 -left-[23px] size-3 rounded-full border-2 border-card bg-blue"
            />
            <p className="m-0 font-semibold">
              {tNode(item.label)}
              {item.internal && (
                <span className="ml-2 align-middle">
                  <Badge tone="neutral" icon="lock">
                    {t('Internal note')}
                  </Badge>
                </span>
              )}
            </p>
            <p className="t-support m-0">
              {tNode(formatSlot(item.at))}
              {item.by && ` · ${tNode(BY_LABELS[item.by] ?? item.by)}`}
            </p>
            {item.note && <p className="m-0 mt-1 whitespace-pre-line">{item.note}</p>}
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Stars shown as a picture, with the number as words for screen readers. */
export function Stars({ value, size = 'md' }: { value: number; size?: 'sm' | 'md' }) {
  const rounded = Math.round(value);
  return (
    <span
      className={`inline-flex items-center gap-0.5 text-amber-text ${size === 'sm' ? '[&_.ic]:size-4' : '[&_.ic]:size-5'}`}
      role="img"
      aria-label={t('{value} out of 5 stars', { value: value.toFixed(1).replace(/\.0$/, '') })}
    >
      {[1, 2, 3, 4, 5].map((star) => (
        <span key={star} className={star <= rounded ? '' : 'opacity-30'}>
          <Icon name="star" />
        </span>
      ))}
    </span>
  );
}

const STAR_WORDS = ['', 'Very poor', 'Poor', 'Okay', 'Good', 'Excellent'];

/** Pick 1 to 5 stars. The choice is shown as a word too, not only by colour. */
export function StarInput({
  label,
  value,
  onChange,
  error,
  optional = false,
}: {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  error?: string;
  optional?: boolean;
}) {
  const labelId = useId();
  const options = ['1', '2', '3', '4', '5'];
  const radio = useRovingRadio(options, value === null ? undefined : String(value), (next) =>
    onChange(Number(next)),
  );
  return (
    <div className={error ? 'pick-group has-error' : 'pick-group'}>
      <div className="pick-head">
        <span className="t-label" id={labelId}>
          {tNode(label)}
          {optional && <span className="t-support"> {t('(optional)')}</span>}
        </span>
        <span className="picked" aria-live="polite">
          {value !== null && <Icon name="check" />}
          {t('Selected:')}{' '}
          <b>
            {value === null
              ? t('None')
              : t('{stars} stars, {word}', { stars: value, word: t(STAR_WORDS[value]!) })}
          </b>
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <div className="chipset" role="radiogroup" aria-labelledby={labelId}>
          {options.map((option) => {
            const on = value !== null && Number(option) <= value;
            return (
              <button
                key={option}
                className={`pchip min-w-11 justify-center ${on ? '' : ''}`}
                aria-label={t('{stars} stars', { stars: option })}
                {...radio(option)}
              >
                <span className={on ? 'text-current' : 'opacity-40'}>
                  <Icon name="star" />
                </span>
                {tNode(option)}
              </button>
            );
          })}
        </div>
        {optional && value !== null && (
          <button
            type="button"
            className="min-h-11 cursor-pointer border-0 bg-transparent px-2 font-semibold text-blue-700 underline"
            onClick={() => onChange(null)}
          >
            {t('Clear')}
          </button>
        )}
      </div>
      {error && (
        <p className="err-msg">
          <Icon name="alert" />
          {tNode(error)}
        </p>
      )}
    </div>
  );
}

export function ListSkeleton({ rows = 3, label }: { rows?: number; label: string }) {
  return (
    <div className="flex flex-col gap-3" role="status" aria-busy="true" aria-label={tNode(label)}>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="rounded-lg border border-line bg-card p-4">
          <Skeleton height={22} width="50%" />
          <div className="mt-2">
            <Skeleton height={16} width="70%" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** A labelled value on a details card. */
export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="t-support">{tNode(label)}</dt>
      <dd className="m-0 font-semibold break-words">{children}</dd>
    </div>
  );
}

/**
 * Runs a server action and says how it went: the success message, or the server's reason it
 * failed. Refreshes the given lists afterwards, and the notifications.
 */
export function useAction() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  async function run<T>(
    action: () => Promise<T>,
    success: string,
    { keys = [], undo }: { keys?: QueryKey[]; undo?: () => void } = {},
  ): Promise<T | undefined> {
    setBusy(true);
    try {
      const result = await action();
      toast(success, undo ? { undo } : undefined);
      return result;
    } catch (error) {
      toast(error instanceof ApiError ? error.message : 'Something went wrong. Please try again.', {
        type: 'error',
      });
      return undefined;
    } finally {
      setBusy(false);
      await Promise.all(
        [...keys, ['notifications']].map((key) => queryClient.invalidateQueries({ queryKey: key })),
      );
    }
  }

  return { busy, run };
}

/** The fields' messages from a failed server check, or none. */
export function serverFields(error: unknown): Record<string, string> {
  return error instanceof ApiError ? error.fields : {};
}

/** An on/off switch with its label, styled like the account settings. */
export function Switch({
  label,
  hint,
  checked,
  disabled = false,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="switch">
      <span className="flex flex-col">
        <span>{tNode(label)}</span>
        {hint && <span className="t-support">{tNode(hint)}</span>}
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
    </label>
  );
}

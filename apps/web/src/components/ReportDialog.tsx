import {
  MAX_EVIDENCE_FILES,
  REPORT_REASON_LABELS,
  reportReasonSchema,
  type PropertySummary,
  type ReportReason,
} from '@urcst/shared';
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/useAuth';
import { ApiError, api } from '../lib/api';
import { Button, buttonClass } from './Button';
import { Icon } from './Icon';
import { Modal } from './Modal';
import { PickGroup } from './PickGroup';
import { useToast } from './Toast';
import { t, tNode } from '../i18n';

const REASONS = reportReasonSchema.options.map((value) => ({
  value,
  label: REPORT_REASON_LABELS[value],
}));

/** Screenshots or photos that back up a report. Only administrators can open them. */
export function EvidencePicker({
  files,
  onChange,
  max = MAX_EVIDENCE_FILES,
}: {
  files: File[];
  onChange: (files: File[]) => void;
  max?: number;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="field">
      <span className="label">{t('Evidence (optional)')}</span>
      <p className="t-help m-0">
        {t(
          'Add up to {count} screenshots or photos (JPG, PNG or PDF, 5 MB each). Only administrators can see them.',
          { count: max },
        )}
      </p>
      <input
        ref={input}
        className="sr-only"
        type="file"
        id="evidence-files"
        accept="image/jpeg,image/png,application/pdf"
        multiple
        onChange={(event) => {
          const picked = [...(event.target.files ?? [])];
          onChange([...files, ...picked].slice(0, max));
          event.target.value = '';
        }}
      />
      {files.length < max && (
        <Button
          variant="secondary"
          icon="upload"
          className="self-start"
          onClick={() => input.current?.click()}
        >
          {t('Add files')}
        </Button>
      )}
      {files.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {files.map((file, index) => (
            <li
              key={`${file.name}-${index}`}
              className="flex items-center justify-between gap-2 rounded-md border border-line px-3 py-1"
            >
              <span className="truncate">
                <Icon name="doc" /> {file.name}
              </span>
              <button
                type="button"
                className="icon-btn"
                aria-label={t('Remove {name}', { name: file.name })}
                onClick={() => onChange(files.filter((_, at) => at !== index))}
              >
                <Icon name="x" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function ReportDialog({
  property,
  onClose,
}: {
  property: Pick<PropertySummary, 'id' | 'title'>;
  onClose: () => void;
}) {
  const toast = useToast();
  const { user } = useAuth();
  const [reason, setReason] = useState<ReportReason>();
  const [details, setDetails] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [tracked, setTracked] = useState(false);

  async function send() {
    if (!reason) {
      setError('Please choose what is wrong.');
      return;
    }
    setBusy(true);
    try {
      const sent = await api.reportProperty(property.id, {
        reason,
        details: details.trim() || undefined,
      });
      if (sent.tracked && files.length > 0) {
        await api.addReportEvidence(sent.id, files).catch(() =>
          toast(
            'Your report was sent, but the files could not be added. Add them from My reports.',
            {
              type: 'error',
            },
          ),
        );
      }
      if (sent.tracked) {
        setTracked(true);
      } else {
        onClose();
        toast('Thank you. Your report was sent to administrators.');
      }
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  }

  if (tracked) {
    return (
      <Modal
        title={t('Report sent')}
        icon="check"
        tone="success"
        onClose={onClose}
        footer={
          <>
            <Button variant="secondary" onClick={onClose}>
              {t('Close')}
            </Button>
            <Link className={buttonClass()} to="/my-reports">
              {t('Follow it in My reports')}
            </Link>
          </>
        }
      >
        <p>
          {t(
            'Thank you. An administrator will look into it. The listing stays visible while they check.',
          )}
        </p>
      </Modal>
    );
  }

  return (
    <Modal
      alert
      title={t('Report a problem with "{title}"', { title: property.title })}
      icon="flag"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('Cancel')}
          </Button>
          <Button disabled={busy} onClick={() => void send()}>
            {t('Send report')}
          </Button>
        </>
      }
    >
      <p>
        {t('Administrators will check the listing. Your name is shared with administrators only.')}
      </p>
      <PickGroup
        label={t('What is wrong?')}
        value={reason}
        options={REASONS}
        none={t('Nothing yet')}
        compact
        onChange={(value) => {
          setReason(value);
          setError('');
        }}
      />
      <div className="field">
        <label htmlFor="report-details">{t('Details (optional)')}</label>
        <textarea
          className="textarea"
          id="report-details"
          value={details}
          maxLength={1000}
          placeholder={t('Tell us what you noticed.')}
          onChange={(event) => setDetails(event.target.value)}
        />
      </div>
      {user ? (
        <EvidencePicker files={files} onChange={setFiles} />
      ) : (
        <p className="t-support m-0">
          {t('Log in to add screenshots and follow your report in My reports.')}
        </p>
      )}
      {error && (
        <p className="err-msg" role="alert">
          <Icon name="alert" />
          {tNode(error)}
        </p>
      )}
    </Modal>
  );
}

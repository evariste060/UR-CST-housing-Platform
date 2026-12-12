import {
  CONTENT_REPORT_REASON_LABELS,
  CONTENT_REPORT_REASONS,
  type ContentReportInput,
  type ContentReportReason,
} from '@urcst/shared';
import { useState } from 'react';
import { t, tNode } from '../i18n';
import { Button } from './Button';
import { Field } from './Field';
import { Icon } from './Icon';
import { Modal } from './Modal';
import { PickGroup } from './PickGroup';
import { useAction } from './Workflow';

const REASONS = CONTENT_REPORT_REASONS.map((value) => ({
  value,
  label: CONTENT_REPORT_REASON_LABELS[value],
}));

/** Reports a review or a roommate profile to administrators. */
export function ContentReportDialog({
  title,
  intro,
  send,
  onClose,
}: {
  title: string;
  intro: string;
  send: (input: ContentReportInput) => Promise<unknown>;
  onClose: () => void;
}) {
  const [reason, setReason] = useState<ContentReportReason>();
  const [details, setDetails] = useState('');
  const [error, setError] = useState('');
  const { busy, run } = useAction();

  async function submit() {
    if (!reason) {
      setError('Please choose what is wrong.');
      return;
    }
    const done = await run(
      () => send({ reason, details: details.trim() || undefined }),
      'Thank you. Administrators will look at your report.',
    );
    if (done) onClose();
  }

  return (
    <Modal
      alert
      title={title}
      icon="flag"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('Cancel')}
          </Button>
          <Button disabled={busy} onClick={() => void submit()}>
            {t('Send report')}
          </Button>
        </>
      }
    >
      <p>{tNode(intro)}</p>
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
      <Field
        id="content-report-details"
        label={t('Details (optional)')}
        rows={3}
        maxLength={1000}
        value={details}
        onChange={setDetails}
      />
      {error && (
        <p className="err-msg" role="alert">
          <Icon name="alert" />
          {tNode(error)}
        </p>
      )}
    </Modal>
  );
}

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  MAX_EVIDENCE_FILES,
  REPORT_REASON_LABELS,
  REPORT_STATUS_LABELS,
  type MyReport,
} from '@urcst/shared';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button } from '../components/Button';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Icon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { Pagination } from '../components/Pagination';
import { EvidencePicker } from '../components/ReportDialog';
import { EmptyState, ErrorState } from '../components/StateBlocks';
import {
  ListSkeleton,
  PageHeader,
  ReportStatusBadge,
  Timeline,
  useAction,
} from '../components/Workflow';
import { api } from '../lib/api';
import { formatDate } from '../lib/format';
import { t, tNode } from '../i18n';

const PAGE_SIZE = 10;

function ReportRow({ report, open }: { report: MyReport; open: boolean }) {
  const [replying, setReplying] = useState(false);
  const [adding, setAdding] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const { busy, run } = useAction();
  const question =
    report.status === 'INFO_REQUIRED'
      ? [...report.updates].reverse().find((item) => item.status === 'INFO_REQUIRED')?.note
      : null;
  const closed = report.status === 'RESOLVED' || report.status === 'DISMISSED';
  const room = MAX_EVIDENCE_FILES - report.attachments;

  return (
    <li
      className={`list-item flex flex-col gap-2 rounded-lg border bg-card p-4 ${open ? 'border-blue' : 'border-line'}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <span className="flex flex-col">
          <Link className="font-semibold" to={`/properties/${report.property.id}`}>
            {report.property.title}
          </Link>
          <span>{tNode(REPORT_REASON_LABELS[report.reason])}</span>
          <span className="t-support">
            {t('Sent {date}', { date: formatDate(report.createdAt) })}
            {report.attachments > 0 && ` · ${t('{count} files', { count: report.attachments })}`}
          </span>
        </span>
        <ReportStatusBadge status={report.status} />
      </div>
      {question && (
        <div className="notice warn">
          <Icon name="help" />
          <span>
            <b>{t('An administrator asks:')}</b> {question}
          </span>
        </div>
      )}
      {closed && (
        <p className="t-support m-0">
          {report.status === 'RESOLVED'
            ? t(
                'An administrator dealt with this report. Thank you for helping keep listings accurate.',
              )
            : t('An administrator checked and found no problem with the listing.')}
        </p>
      )}
      {!closed && (
        <div className="flex flex-wrap gap-2">
          {question && (
            <Button size="sm" icon="send" onClick={() => setReplying(true)}>
              {t('Answer')}
            </Button>
          )}
          {room > 0 && (
            <Button size="sm" variant="secondary" icon="upload" onClick={() => setAdding(true)}>
              {t('Add evidence')}
            </Button>
          )}
        </div>
      )}
      <details open={open}>
        <summary className="min-h-11 cursor-pointer content-center font-semibold text-blue-700">
          {t('Updates')}
        </summary>
        <Timeline
          title="Updates"
          items={report.updates.map((item) => ({
            label: item.status ? REPORT_STATUS_LABELS[item.status] : 'You replied',
            note: item.note,
            at: item.createdAt,
          }))}
        />
      </details>
      {replying && (
        <ConfirmDialog
          title={t('Answer the administrator')}
          body={question ?? ''}
          confirm={t('Send answer')}
          icon="send"
          field={{ label: 'Your answer', required: 'Please write your answer.' }}
          onCancel={() => setReplying(false)}
          onConfirm={(message) => {
            setReplying(false);
            void run(
              () => api.replyToReport(report.id, message),
              'Answer sent. The administrator will continue.',
              {
                keys: [['my-reports']],
              },
            );
          }}
        />
      )}
      {adding && (
        <Modal
          title={t('Add evidence')}
          icon="upload"
          onClose={() => setAdding(false)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setAdding(false)}>
                {t('Cancel')}
              </Button>
              <Button
                disabled={busy || files.length === 0}
                onClick={() =>
                  void run(
                    () => api.addReportEvidence(report.id, files),
                    'Files added to your report.',
                    {
                      keys: [['my-reports']],
                    },
                  ).then((done) => {
                    if (done) {
                      setFiles([]);
                      setAdding(false);
                    }
                  })
                }
              >
                {t('Upload')}
              </Button>
            </>
          }
        >
          <EvidencePicker files={files} onChange={setFiles} max={room} />
        </Modal>
      )}
    </li>
  );
}

/** Reports the signed-in person has sent, and what administrators did with them. */
export function MyReportsPage() {
  const [params] = useSearchParams();
  const openId = params.get('open');
  const [page, setPage] = useState(1);
  const { data, isError, refetch } = useQuery({
    queryKey: ['my-reports', page],
    queryFn: () => api.myReports(page, PAGE_SIZE),
    placeholderData: keepPreviousData,
  });

  function content() {
    if (isError) {
      return (
        <ErrorState
          title={t('Your reports could not be loaded.')}
          text={t('Check your internet connection, then try again.')}
          actions={<Button onClick={() => void refetch()}>{t('Try again')}</Button>}
        />
      );
    }
    if (!data) return <ListSkeleton label={t('Loading your reports')} />;
    if (data.items.length === 0) {
      return (
        <EmptyState
          icon="flag"
          title={t('No reports')}
          text={t(
            'If a listing looks wrong or suspicious, choose "Report a problem" on the listing.',
          )}
        />
      );
    }
    return (
      <div className="flex flex-col gap-4">
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {data.items.map((report) => (
            <ReportRow key={report.id} report={report} open={report.id === openId} />
          ))}
        </ul>
        {data.total > PAGE_SIZE && (
          <Pagination
            page={page}
            pageSize={PAGE_SIZE}
            total={data.total}
            noun={t('reports')}
            label={t('Report pages')}
            onChange={setPage}
          />
        )}
      </div>
    );
  }

  return (
    <main className="page" id="main">
      <PageHeader
        title={t('My reports')}
        intro={t(
          'Listings you reported and what administrators found. Internal notes stay private.',
        )}
      />
      {content()}
    </main>
  );
}

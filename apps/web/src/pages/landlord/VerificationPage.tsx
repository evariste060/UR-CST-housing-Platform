import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  DOCUMENT_KIND_LABELS,
  DOCUMENT_KINDS,
  ID_TYPE_LABELS,
  ID_TYPES,
  LANDLORD_CHECKED_NOTE,
  MAX_DOCUMENT_BYTES,
  MAX_DOCUMENTS,
  PROPERTY_ROLE_LABELS,
  PROPERTY_ROLES,
  VERIFICATION_STATUS_LABELS,
  verificationRequestSchema,
  toFieldErrors,
  type DocumentKind,
  type IdDocumentType,
  type LandlordVerificationState,
  type PropertyRole,
} from '@urcst/shared';
import { useRef, useState, type FormEvent } from 'react';
import { Button, buttonClass } from '../../components/Button';
import { Field } from '../../components/Field';
import { Icon } from '../../components/Icon';
import { PickGroup } from '../../components/PickGroup';
import { ErrorState } from '../../components/StateBlocks';
import {
  formatSlot,
  ListSkeleton,
  PageHeader,
  serverFields,
  Timeline,
  useAction,
  VerificationStatusBadge,
} from '../../components/Workflow';
import { api } from '../../lib/api';
import { t, tNode } from '../../i18n';

const KEY = ['verification'];
const MB = 1024 * 1024;

interface PickedFile {
  file: File;
  kind: DocumentKind;
}

const STATUS_TEXT: Partial<Record<LandlordVerificationState['status'], string>> = {
  UNVERIFIED:
    'Ask an administrator to check your identity. Students then see "Identity checked by admin" on your listings.',
  PENDING:
    'Your request is waiting for an administrator. You will get a notification when they decide.',
  UNDER_REVIEW: 'An administrator is checking your documents now.',
  VERIFIED: LANDLORD_CHECKED_NOTE,
  REJECTED: 'Your request was not approved. Read the reason below, then send a new request.',
  INFO_REQUIRED:
    'An administrator needs more information. Add what they asked for and send it again.',
  SUSPENDED: 'Your identity check is suspended. Contact the platform team through Help & support.',
};

function RequestForm({ state }: { state: LandlordVerificationState }) {
  const queryClient = useQueryClient();
  const resubmitting = state.status === 'INFO_REQUIRED' && state.current !== null;
  const current = state.current;
  const [legalName, setLegalName] = useState(resubmitting ? (current?.legalName ?? '') : '');
  const [idType, setIdType] = useState<IdDocumentType | undefined>(
    resubmitting ? current?.idType : undefined,
  );
  const [idNumber, setIdNumber] = useState('');
  const [propertyRole, setPropertyRole] = useState<PropertyRole | undefined>(
    resubmitting ? current?.propertyRole : undefined,
  );
  const [notes, setNotes] = useState('');
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const input = useRef<HTMLInputElement>(null);
  const { busy, run } = useAction();
  const room = MAX_DOCUMENTS - (resubmitting ? (current?.documents.length ?? 0) : 0) - files.length;

  async function submit(event: FormEvent) {
    event.preventDefault();
    const kinds = files.map(({ kind }) => kind);
    const parsed = verificationRequestSchema.safeParse({
      legalName,
      idType,
      idNumber,
      propertyRole,
      notes: notes.trim() || undefined,
      kinds,
    });
    const found: Record<string, string> = parsed.success ? {} : toFieldErrors(parsed.error);
    const hasIdentity =
      kinds.includes('IDENTITY') ||
      (resubmitting && current?.documents.some(({ kind }) => kind === 'IDENTITY'));
    if (!hasIdentity) found.documents = 'Please add a photo or scan of your identity document.';
    if (files.some(({ file }) => file.size > MAX_DOCUMENT_BYTES))
      found.documents = 'Each file must be 5 MB or smaller.';
    if (!parsed.success || Object.keys(found).length > 0) {
      setErrors(found);
      return;
    }
    setErrors({});
    const form = new FormData();
    form.append('legalName', parsed.data.legalName);
    form.append('idType', parsed.data.idType);
    form.append('idNumber', parsed.data.idNumber);
    form.append('propertyRole', parsed.data.propertyRole);
    if (parsed.data.notes) form.append('notes', parsed.data.notes);
    form.append('kinds', JSON.stringify(kinds));
    for (const { file } of files) form.append('documents', file);
    let failure: unknown;
    const saved = await run(
      () =>
        api.submitVerification(form).catch((error: unknown) => {
          failure = error;
          throw error;
        }),
      'Sent. An administrator will check your documents.',
      { keys: [KEY] },
    );
    if (saved) queryClient.setQueryData(KEY, saved);
    else setErrors(serverFields(failure));
  }

  return (
    <form className="panel flex flex-col gap-4" onSubmit={(event) => void submit(event)} noValidate>
      <h2 className="t-card m-0">
        {resubmitting ? t('Send more information') : t('Request an identity check')}
      </h2>
      <div className="notice info">
        <Icon name="lock" />
        <span>
          {t(
            'Your documents are stored privately. Only platform administrators can open them, and every time they do it is recorded. Students never see them.',
          )}
        </span>
      </div>
      <Field
        id="vf-name"
        label={t('Full legal name')}
        required
        value={legalName}
        error={errors.legalName}
        onChange={setLegalName}
        autoComplete="name"
      />
      <PickGroup
        label={t('ID type')}
        value={idType}
        none={t('Nothing yet')}
        compact
        error={errors.idType}
        options={ID_TYPES.map((value) => ({ value, label: ID_TYPE_LABELS[value] }))}
        onChange={setIdType}
      />
      <Field
        id="vf-number"
        label={t('ID number')}
        required
        value={idNumber}
        help={
          resubmitting
            ? t('Enter it again so we can match your documents.')
            : t('As written on your document.')
        }
        error={errors.idNumber}
        onChange={setIdNumber}
      />
      <PickGroup
        label={t('Your connection to the property')}
        value={propertyRole}
        none={t('Nothing yet')}
        compact
        error={errors.propertyRole}
        options={PROPERTY_ROLES.map((value) => ({ value, label: PROPERTY_ROLE_LABELS[value] }))}
        onChange={setPropertyRole}
      />
      <div className="field">
        <span className="label">{t('Documents')}</span>
        <p className="t-help m-0">
          {t(
            'PDF, JPG or PNG, up to 5 MB each. Add your ID, and proof of ownership or the owner’s permission if you have it.',
          )}
        </p>
        <input
          ref={input}
          className="sr-only"
          type="file"
          accept="application/pdf,image/jpeg,image/png"
          multiple
          aria-label={t('Choose documents')}
          onChange={(event) => {
            const picked = [...(event.target.files ?? [])].slice(0, Math.max(0, room));
            const firstKind: DocumentKind =
              files.length === 0 && !resubmitting ? 'IDENTITY' : 'OTHER';
            setFiles([
              ...files,
              ...picked.map((file, index) => ({
                file,
                kind: index === 0 ? firstKind : ('OTHER' as DocumentKind),
              })),
            ]);
            event.target.value = '';
          }}
        />
        {room > 0 && (
          <Button
            variant="secondary"
            icon="upload"
            className="self-start"
            onClick={() => input.current?.click()}
          >
            {t('Add documents')}
          </Button>
        )}
        {files.map((picked, index) => (
          <div
            key={`${picked.file.name}-${index}`}
            className="flex flex-col gap-2 rounded-md border border-line p-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="truncate font-semibold">
                <Icon name="doc" /> {picked.file.name}{' '}
                <span className="t-support">({(picked.file.size / MB).toFixed(1)} MB)</span>
              </span>
              <button
                type="button"
                className="icon-btn"
                aria-label={t('Remove {name}', { name: picked.file.name })}
                onClick={() => setFiles(files.filter((_, at) => at !== index))}
              >
                <Icon name="x" />
              </button>
            </div>
            <PickGroup
              label={t('What is this document?')}
              value={picked.kind}
              compact
              options={DOCUMENT_KINDS.map((value) => ({
                value,
                label: DOCUMENT_KIND_LABELS[value],
              }))}
              onChange={(kind) =>
                setFiles(files.map((item, at) => (at === index ? { ...item, kind } : item)))
              }
            />
          </div>
        ))}
        {errors.documents && (
          <p className="err-msg">
            <Icon name="alert" />
            {tNode(errors.documents)}
          </p>
        )}
      </div>
      <Field
        id="vf-notes"
        label={t('Anything the administrator should know? (optional)')}
        rows={3}
        maxLength={1000}
        value={notes}
        onChange={setNotes}
      />
      <div>
        <button type="submit" className={buttonClass()} disabled={busy}>
          <Icon name="send" />
          {resubmitting ? t('Send again') : t('Send for checking')}
        </button>
      </div>
    </form>
  );
}

export function LandlordVerificationPage() {
  const { data, isError, refetch } = useQuery({ queryKey: KEY, queryFn: api.verification });

  function content() {
    if (isError) {
      return (
        <ErrorState
          title={t('Your identity check could not be loaded.')}
          text={t('Check your internet connection, then try again.')}
          actions={<Button onClick={() => void refetch()}>{t('Try again')}</Button>}
        />
      );
    }
    if (!data) return <ListSkeleton label={t('Loading')} />;
    const current = data.current;
    return (
      <div className="flex flex-col gap-4">
        <section className="panel flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="t-card m-0">{t('Status')}</h2>
            <VerificationStatusBadge status={data.status} />
          </div>
          <p className="m-0">
            {tNode(STATUS_TEXT[data.status] ?? VERIFICATION_STATUS_LABELS[data.status])}
          </p>
          {current?.adminNote &&
            (data.status === 'REJECTED' ||
              data.status === 'INFO_REQUIRED' ||
              data.status === 'SUSPENDED') && (
              <div className="notice warn">
                <Icon name="info" />
                <span>
                  <b>{t('Administrator note:')}</b> {current.adminNote}
                </span>
              </div>
            )}
          {current && (
            <>
              <dl className="m-0 grid gap-2 phone:grid-cols-2">
                <div>
                  <dt className="t-support">{t('Name')}</dt>
                  <dd className="m-0 font-semibold">{current.legalName}</dd>
                </div>
                <div>
                  <dt className="t-support">{tNode(ID_TYPE_LABELS[current.idType])}</dt>
                  <dd className="m-0 font-semibold">{current.idNumber}</dd>
                </div>
                <div>
                  <dt className="t-support">{t('Sent')}</dt>
                  <dd className="m-0">{tNode(formatSlot(current.submittedAt))}</dd>
                </div>
              </dl>
              <ul className="m-0 flex list-none flex-col gap-1 p-0">
                {current.documents.map((document) => (
                  <li key={document.id}>
                    <a
                      className="inline-flex min-h-11 items-center gap-2 font-semibold text-blue-700"
                      href={api.verificationDocumentUrl(document.id)}
                      download
                    >
                      <Icon name="doc" /> {tNode(DOCUMENT_KIND_LABELS[document.kind])}:{' '}
                      {document.fileName}
                    </a>
                  </li>
                ))}
              </ul>
              <Timeline
                items={current.history.map((item) => ({
                  label: VERIFICATION_STATUS_LABELS[item.status],
                  note: item.note,
                  by: item.by,
                  at: item.createdAt,
                }))}
              />
            </>
          )}
        </section>
        {data.canSubmit && <RequestForm state={data} />}
        {data.previous.length > 0 && (
          <section className="panel">
            <h2 className="t-card">{t('Earlier requests')}</h2>
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {data.previous.map((item) => (
                <li key={item.id} className="flex flex-wrap items-center gap-2">
                  <VerificationStatusBadge status={item.status} />
                  <span className="t-support">{tNode(formatSlot(item.submittedAt))}</span>
                  {item.adminNote && <span>{item.adminNote}</span>}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    );
  }

  return (
    <main className="page" id="main">
      <PageHeader
        title={t('Identity check')}
        intro={t(
          'An administrator checks your ID so students know who they are dealing with. It is never automatic.',
        )}
      />
      {content()}
    </main>
  );
}

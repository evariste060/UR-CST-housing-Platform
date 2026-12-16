import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  GUEST_HABITS,
  MATCH_LABELS,
  NOISE_LEVELS,
  ROOM_SHARING,
  ROOM_TYPE_LABELS,
  roomTypeSchema,
  ROOMMATE_LABELS,
  roommateMessageSchema,
  roommateProfileSchema,
  SLEEP_HABITS,
  SMOKING,
  TIDINESS,
  toFieldErrors,
  type MyRoommateProfile,
  type RoommateMatch,
  type RoommateProfileInput,
  type RoommateRequestItem,
  type RoomSharing,
} from '@urcst/shared';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CountTabs } from '../../admin/Tabs';
import { Badge } from '../../components/Badge';
import { Button, buttonClass } from '../../components/Button';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ContentReportDialog } from '../../components/ContentReportDialog';
import { Field } from '../../components/Field';
import { Icon } from '../../components/Icon';
import { Modal } from '../../components/Modal';
import { Pagination } from '../../components/Pagination';
import { PickGroup } from '../../components/PickGroup';
import { EmptyState, ErrorState, Skeleton } from '../../components/StateBlocks';
import {
  ListSkeleton,
  PageHeader,
  serverFields,
  Switch,
  useAction,
} from '../../components/Workflow';
import { ApiError, api } from '../../lib/api';
import { formatRwf, formatWhen, initials } from '../../lib/format';
import { useLocations } from '../../student/queries';
import { t, tNode } from '../../i18n';

type Tab = 'matches' | 'requests' | 'connections' | 'profile';
const PAGE_SIZE = 10;
const PROFILE_KEY = ['roommates', 'profile'];
const REQUESTS_KEY = ['roommates', 'requests'];

function options<T extends string>(values: readonly T[], labels: Record<T, string>) {
  return values.map((value) => ({ value, label: labels[value] }));
}

function Avatar({ name, photoUrl }: { name: string; photoUrl: string | null }) {
  return photoUrl ? (
    <img className="size-12 flex-none rounded-full object-cover" src={photoUrl} alt="" />
  ) : (
    <span className="avatar size-12! flex-none">{initials(name)}</span>
  );
}

type Draft = Omit<RoommateProfileInput, 'budgetMin' | 'budgetMax'> & {
  budgetMin: string;
  budgetMax: string;
};

function toDraft(profile: MyRoommateProfile | null): Partial<Draft> {
  if (!profile) return { areaCode: null, roomType: null, intro: '', budgetMin: '', budgetMax: '' };
  return {
    intro: profile.intro,
    budgetMin: String(profile.budgetMin),
    budgetMax: String(profile.budgetMax),
    areaCode: profile.areaCode,
    roomType: profile.roomType,
    moveInDate: profile.moveInDate,
    sharing: profile.sharing,
    sleep: profile.sleep,
    tidiness: profile.tidiness,
    noise: profile.noise,
    guests: profile.guests,
    smoking: profile.smoking,
  };
}

function ProfileForm({
  profile,
  onSaved,
}: {
  profile: MyRoommateProfile | null;
  onSaved: () => void;
}) {
  const queryClient = useQueryClient();
  const { data: locations } = useLocations();
  const [draft, setDraft] = useState<Partial<Draft>>(() => toDraft(profile));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { busy, run } = useAction();
  const photo = useRef<HTMLInputElement>(null);
  const set = (patch: Partial<Draft>) => setDraft({ ...draft, ...patch });

  const areaOptions = [
    { value: 'any', label: 'Anywhere near campus' },
    ...(locations ?? []).map(({ id, name }) => ({ value: id, label: name })),
  ];
  if (profile?.areaCode && !areaOptions.some(({ value }) => value === profile.areaCode)) {
    areaOptions.push({ value: profile.areaCode, label: profile.areaName ?? profile.areaCode });
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    const parsed = roommateProfileSchema.safeParse({
      ...draft,
      budgetMin: Number(String(draft.budgetMin ?? '').replace(/\D/g, '')) || undefined,
      budgetMax: Number(String(draft.budgetMax ?? '').replace(/\D/g, '')) || undefined,
    });
    if (!parsed.success) {
      setErrors(toFieldErrors(parsed.error));
      return;
    }
    setErrors({});
    let failure: unknown;
    const saved = await run(
      () =>
        api.saveRoommateProfile(parsed.data).catch((error: unknown) => {
          failure = error;
          throw error;
        }),
      profile
        ? 'Your roommate profile was updated.'
        : 'Your roommate profile is ready. Here are your matches.',
      { keys: [['roommates']] },
    );
    if (saved) {
      queryClient.setQueryData(PROFILE_KEY, saved);
      onSaved();
    } else {
      setErrors(serverFields(failure));
    }
  }

  async function upload(file: File) {
    const saved = await run(() => api.roommatePhoto(file), 'Photo added.', {
      keys: [['roommates']],
    });
    if (saved) queryClient.setQueryData(PROFILE_KEY, saved);
  }

  return (
    <form className="flex flex-col gap-5" onSubmit={(event) => void save(event)} noValidate>
      <div className="notice info">
        <Icon name="lock" />
        <span>
          {t(
            'Other students see your first name, introduction and preferences. Your email and phone number are never shown. Matching never uses religion, ethnicity, health, gender or other sensitive details.',
          )}
        </span>
      </div>
      {profile && (
        <section className="flex flex-wrap items-center gap-3">
          <Avatar name={profile.name} photoUrl={profile.photoUrl} />
          <input
            ref={photo}
            className="sr-only"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            aria-label={t('Profile photo')}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void upload(file);
              event.target.value = '';
            }}
          />
          <Button
            variant="secondary"
            size="sm"
            icon="upload"
            onClick={() => photo.current?.click()}
          >
            {profile.photoUrl ? t('Change photo') : t('Add a photo (optional)')}
          </Button>
          {profile.photoUrl && (
            <Button
              variant="danger-outline"
              size="sm"
              icon="trash"
              onClick={() =>
                void run(() => api.removeRoommatePhoto(), 'Photo removed.', {
                  keys: [['roommates']],
                }).then((saved) => {
                  if (saved) queryClient.setQueryData(PROFILE_KEY, saved);
                })
              }
            >
              {t('Remove photo')}
            </Button>
          )}
        </section>
      )}
      <Field
        id="rm-intro"
        label={t('About you')}
        required
        rows={4}
        maxLength={600}
        value={draft.intro ?? ''}
        placeholder={t(
          'e.g. Second-year civil engineering student. I study in the evenings and like a calm home.',
        )}
        help={t(
          'Do not put your phone number or email here. You can share them after you connect.',
        )}
        error={errors.intro}
        onChange={(intro) => set({ intro })}
      />
      <div className="form-grid">
        <Field
          id="rm-min"
          label={t('Lowest monthly budget (RWF)')}
          required
          inputMode="numeric"
          value={draft.budgetMin ?? ''}
          error={errors.budgetMin}
          onChange={(budgetMin) => set({ budgetMin })}
        />
        <Field
          id="rm-max"
          label={t('Highest monthly budget (RWF)')}
          required
          inputMode="numeric"
          value={draft.budgetMax ?? ''}
          error={errors.budgetMax}
          onChange={(budgetMax) => set({ budgetMax })}
        />
        <Field
          id="rm-move"
          label={t('Move-in date')}
          required
          type="date"
          value={draft.moveInDate ?? ''}
          error={errors.moveInDate}
          onChange={(moveInDate) => set({ moveInDate })}
        />
      </div>
      <PickGroup
        label={t('Preferred area')}
        value={draft.areaCode ?? 'any'}
        options={areaOptions}
        compact
        error={errors.areaCode}
        onChange={(value) => set({ areaCode: value === 'any' ? null : value })}
      />
      <PickGroup
        label={t('Accommodation type')}
        value={draft.roomType ?? 'any'}
        compact
        options={[
          { value: 'any', label: 'Any type' },
          ...options(roomTypeSchema.options, ROOM_TYPE_LABELS),
        ]}
        onChange={(value) =>
          set({ roomType: value === 'any' ? null : (value as Draft['roomType']) })
        }
      />
      <PickGroup
        label={t('Room sharing')}
        value={draft.sharing}
        none={t('Nothing yet')}
        compact
        error={errors.sharing}
        options={options(ROOM_SHARING, ROOMMATE_LABELS.sharing)}
        onChange={(sharing) => set({ sharing })}
      />
      <fieldset className="m-0 flex flex-col gap-4 border-0 p-0">
        <legend className="t-card mb-1">{t('Lifestyle')}</legend>
        <PickGroup
          label={t('Sleep')}
          value={draft.sleep}
          none={t('Nothing yet')}
          compact
          error={errors.sleep}
          options={options(SLEEP_HABITS, ROOMMATE_LABELS.sleep)}
          onChange={(sleep) => set({ sleep })}
        />
        <PickGroup
          label={t('Tidiness')}
          value={draft.tidiness}
          none={t('Nothing yet')}
          compact
          error={errors.tidiness}
          options={options(TIDINESS, ROOMMATE_LABELS.tidiness)}
          onChange={(tidiness) => set({ tidiness })}
        />
        <PickGroup
          label={t('Noise')}
          value={draft.noise}
          none={t('Nothing yet')}
          compact
          error={errors.noise}
          options={options(NOISE_LEVELS, ROOMMATE_LABELS.noise)}
          onChange={(noise) => set({ noise })}
        />
        <PickGroup
          label={t('Guests')}
          value={draft.guests}
          none={t('Nothing yet')}
          compact
          error={errors.guests}
          options={options(GUEST_HABITS, ROOMMATE_LABELS.guests)}
          onChange={(guests) => set({ guests })}
        />
        <PickGroup
          label={t('Smoking')}
          value={draft.smoking}
          none={t('Nothing yet')}
          compact
          error={errors.smoking}
          options={options(SMOKING, ROOMMATE_LABELS.smoking)}
          onChange={(smoking) => set({ smoking })}
        />
      </fieldset>
      {Object.keys(errors).length > 0 && (
        <p className="err-msg" role="alert">
          <Icon name="alert" />
          {t('Please check the highlighted fields.')}
        </p>
      )}
      <div>
        <button type="submit" className={buttonClass()} disabled={busy}>
          <Icon name="check" />
          {profile ? t('Save profile') : t('Create profile')}
        </button>
      </div>
    </form>
  );
}

function ScoreParts({ match }: { match: RoommateMatch }) {
  const words = { good: 'Good match', partial: 'Partly matches', none: 'Different' } as const;
  const icons = { good: 'check', partial: 'dash', none: 'x' } as const;
  return (
    <ul className="m-0 grid list-none gap-1 p-0 text-sm phone:grid-cols-2">
      {match.compatibility.parts.map((part) => (
        <li key={part.key} className="flex items-center gap-1.5">
          <Icon name={icons[part.level]} />
          <span>
            {tNode(MATCH_LABELS[part.key])}: <b>{tNode(words[part.level])}</b>
          </span>
        </li>
      ))}
    </ul>
  );
}

function MatchCard({ match }: { match: RoommateMatch }) {
  const [asking, setAsking] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [, setParams] = useSearchParams();
  const { busy, run } = useAction();
  const { connection } = match;
  const keys = [['roommates']];

  return (
    <li className="list-item flex flex-col gap-3 rounded-lg border border-line bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <span className="flex min-w-0 items-center gap-3">
          <Avatar name={match.name} photoUrl={match.photoUrl} />
          <span className="flex flex-col">
            <b>{match.name}</b>
            <span className="t-support">
              <span className="num">
                {formatRwf(match.budgetMin)} – {formatRwf(match.budgetMax)}
              </span>
              {match.areaName && ` · ${match.areaName}`}
            </span>
          </span>
        </span>
        <span className="flex flex-col items-end">
          <span className="num text-[1.5rem] leading-none font-semibold">
            {match.compatibility.score}%
          </span>
          <span className="t-support">{t('compatible')}</span>
        </span>
      </div>
      <p className="m-0 whitespace-pre-line">{match.intro}</p>
      <div className="flex flex-wrap gap-1.5">
        {[
          ROOMMATE_LABELS.sharing[match.sharing],
          ROOMMATE_LABELS.sleep[match.sleep],
          ROOMMATE_LABELS.tidiness[match.tidiness],
          ROOMMATE_LABELS.noise[match.noise],
          ROOMMATE_LABELS.guests[match.guests],
          ROOMMATE_LABELS.smoking[match.smoking],
        ].map((label) => (
          <span key={label} className="fchip">
            {tNode(label)}
          </span>
        ))}
      </div>
      <details>
        <summary className="min-h-11 cursor-pointer content-center font-semibold text-blue-700">
          {t('Why this score?')}
        </summary>
        <ScoreParts match={match} />
      </details>
      <div className="flex flex-wrap items-center gap-2">
        {connection.status === 'none' && (
          <Button size="sm" icon="send" onClick={() => setAsking(true)}>
            {t('Send a roommate request')}
          </Button>
        )}
        {connection.status === 'sent' && (
          <Badge tone="pending" icon="clock">
            {t('Request sent')}
          </Badge>
        )}
        {connection.status === 'received' && (
          <Button size="sm" variant="secondary" onClick={() => setParams({ tab: 'requests' })}>
            {t('They asked you: answer')}
          </Button>
        )}
        {connection.status === 'connected' && (
          <Button
            size="sm"
            variant="secondary"
            icon="message"
            onClick={() => setParams({ tab: 'connections', open: connection.requestId })}
          >
            {t('Open messages')}
          </Button>
        )}
        <button type="button" className="link-btn" onClick={() => setReporting(true)}>
          <Icon name="flag" /> {t('Make a claim')}
        </button>
      </div>
      {asking && (
        <ConfirmDialog
          title={t('Send a roommate request to {name}?', { name: match.name })}
          body={t(
            'If they accept, you can message each other here. Your contact details stay private until you share them.',
          )}
          confirm={t('Send request')}
          icon="send"
          field={{
            label: 'Short message (optional)',
            placeholder: t('e.g. Hi! I am also looking near Muhima for January.'),
          }}
          onCancel={() => setAsking(false)}
          onConfirm={(message) => {
            setAsking(false);
            void run(
              () => api.requestRoommate(match.userId, message || undefined),
              'Request sent.',
              { keys },
            );
          }}
        />
      )}
      {reporting && (
        <ContentReportDialog
          title={t('Make a claim about this profile')}
          intro={t('Tell administrators what is wrong. The student will not see your name.')}
          send={(input) => api.reportRoommate(match.userId, input)}
          onClose={() => setReporting(false)}
        />
      )}
      {busy && <span className="sr-only">{t('Sending')}</span>}
    </li>
  );
}

function Matches() {
  const [minScore, setMinScore] = useState('0');
  const [sharing, setSharing] = useState<RoomSharing | 'any'>('any');
  const [page, setPage] = useState(1);
  const { data, isError, error, refetch } = useQuery({
    queryKey: ['roommates', 'matches', minScore, sharing, page],
    queryFn: () =>
      api.roommateMatches({
        minScore: Number(minScore),
        sharing: sharing === 'any' ? undefined : sharing,
        page,
        pageSize: PAGE_SIZE,
      }),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <div className="mb-4 flex flex-col gap-3">
        <PickGroup
          label={t('Compatibility')}
          value={minScore}
          compact
          options={[
            { value: '0', label: 'Any score' },
            { value: '50', label: '50% or more' },
            { value: '70', label: '70% or more' },
          ]}
          onChange={(value) => {
            setMinScore(value);
            setPage(1);
          }}
        />
        <PickGroup
          label={t('Room sharing')}
          value={sharing}
          compact
          options={[
            { value: 'any', label: 'Any' },
            ...options(ROOM_SHARING, ROOMMATE_LABELS.sharing),
          ]}
          onChange={(value) => {
            setSharing(value);
            setPage(1);
          }}
        />
      </div>
      {isError ? (
        <ErrorState
          title={error instanceof ApiError ? error.message : t('Matches could not be loaded.')}
          text={t('Check your internet connection, then try again.')}
          actions={<Button onClick={() => void refetch()}>{t('Try again')}</Button>}
        />
      ) : !data ? (
        <ListSkeleton label={t('Loading matches')} />
      ) : data.items.length === 0 ? (
        <EmptyState
          icon="users"
          title={t('No matches yet')}
          text={t('Try a lower compatibility score, or check back as more students join.')}
        />
      ) : (
        <div className="flex flex-col gap-4">
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {data.items.map((match) => (
              <MatchCard key={match.userId} match={match} />
            ))}
          </ul>
          {data.total > PAGE_SIZE && (
            <Pagination
              page={page}
              pageSize={PAGE_SIZE}
              total={data.total}
              noun={t('students')}
              label={t('Match pages')}
              onChange={setPage}
            />
          )}
        </div>
      )}
    </>
  );
}

function RequestRow({ request }: { request: RoommateRequestItem }) {
  const { busy, run } = useAction();
  const keys = [['roommates']];
  return (
    <li className="list-item flex flex-wrap items-start justify-between gap-3 rounded-lg border border-line bg-card p-4">
      <span className="flex min-w-0 items-center gap-3">
        <Avatar name={request.other.name} photoUrl={request.other.photoUrl} />
        <span className="flex flex-col">
          <b>{request.other.name}</b>
          <span className="t-support">{tNode(formatWhen(request.createdAt))}</span>
          {request.message && <span className="mt-1">{request.message}</span>}
        </span>
      </span>
      {request.direction === 'received' ? (
        <span className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="success"
            icon="check"
            disabled={busy}
            onClick={() =>
              void run(
                () => api.respondRoommate(request.id, true),
                'Request accepted. You can now message each other.',
                { keys },
              )
            }
          >
            {t('Accept')}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            icon="x"
            disabled={busy}
            onClick={() =>
              void run(() => api.respondRoommate(request.id, false), 'Request declined.', { keys })
            }
          >
            {t('Decline')}
          </Button>
        </span>
      ) : (
        <Button
          size="sm"
          variant="danger-outline"
          icon="x"
          disabled={busy}
          onClick={() =>
            void run(() => api.cancelRoommateRequest(request.id), 'Request cancelled.', { keys })
          }
        >
          {t('Cancel request')}
        </Button>
      )}
    </li>
  );
}

function Requests() {
  const { data, isError, refetch } = useQuery({
    queryKey: REQUESTS_KEY,
    queryFn: api.roommateRequests,
  });
  if (isError) {
    return (
      <ErrorState
        title={t('Requests could not be loaded.')}
        text={t('Check your internet connection, then try again.')}
        actions={<Button onClick={() => void refetch()}>{t('Try again')}</Button>}
      />
    );
  }
  if (!data) return <ListSkeleton label={t('Loading requests')} />;
  return (
    <div className="flex flex-col gap-6">
      <section>
        <h2 className="t-card">{t('Requests for you')}</h2>
        {data.received.length === 0 ? (
          <p className="t-support">{t('No requests waiting for you.')}</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {data.received.map((request) => (
              <RequestRow key={request.id} request={request} />
            ))}
          </ul>
        )}
      </section>
      <section>
        <h2 className="t-card">{t('Requests you sent')}</h2>
        {data.sent.length === 0 ? (
          <p className="t-support">{t('You have no requests waiting for an answer.')}</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {data.sent.map((request) => (
              <RequestRow key={request.id} request={request} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Thread({ requestId, onClose }: { requestId: string; onClose: () => void }) {
  const queryClient = useQueryClient();
  const { data, isError, refetch } = useQuery({
    queryKey: ['roommates', 'thread', requestId],
    queryFn: () => api.roommateThread(requestId),
    refetchInterval: 30_000,
  });
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [ending, setEnding] = useState(false);
  const { busy, run } = useAction();
  const bottom = useRef<HTMLDivElement>(null);
  const count = data?.messages.length ?? 0;

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: 'nearest' });
  }, [count]);

  async function send(event: FormEvent) {
    event.preventDefault();
    const parsed = roommateMessageSchema.safeParse({ body: draft });
    if (!parsed.success) {
      setError(toFieldErrors(parsed.error).body ?? '');
      return;
    }
    setError('');
    const thread = await run(
      () => api.sendRoommateMessage(requestId, parsed.data.body),
      'Message sent.',
      {
        keys: [REQUESTS_KEY],
      },
    );
    if (thread) {
      queryClient.setQueryData(['roommates', 'thread', requestId], thread);
      setDraft('');
    }
  }

  return (
    <Modal
      wide
      title={data ? t('Messages with {name}', { name: data.request.other.name }) : t('Messages')}
      icon="message"
      onClose={onClose}
      footer={
        <>
          <Button variant="danger-outline" icon="x" onClick={() => setEnding(true)}>
            {t('End connection')}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            {t('Close')}
          </Button>
        </>
      }
    >
      {isError ? (
        <ErrorState
          title={t('Messages could not be loaded.')}
          text={t('Check your internet connection, then try again.')}
          actions={<Button onClick={() => void refetch()}>{t('Try again')}</Button>}
        />
      ) : !data ? (
        <Skeleton height={200} />
      ) : (
        <>
          <p className="t-support">
            {t(
              'Only the two of you can see these messages. Meet in a public place first and never pay anyone before seeing the room.',
            )}
          </p>
          <div
            className="flex max-h-[45vh] flex-col gap-2 overflow-y-auto rounded-md border border-line p-3"
            aria-live="polite"
          >
            {data.messages.length === 0 && (
              <p className="t-support m-0">{t('No messages yet. Say hello!')}</p>
            )}
            {data.messages.map((message) => (
              <div
                key={message.id}
                className={`max-w-[80%] rounded-lg px-3 py-2 ${message.mine ? 'self-end bg-blue text-white' : 'self-start bg-slate-100 text-ink'}`}
              >
                <span className="sr-only">
                  {message.mine ? t('You:') : `${data.request.other.name}:`}
                </span>
                <p className="m-0 whitespace-pre-line">{message.body}</p>
                <span className={`text-sm ${message.mine ? 'text-white/85' : 'text-muted'}`}>
                  {tNode(formatWhen(message.createdAt))}
                </span>
              </div>
            ))}
            <div ref={bottom} />
          </div>
          <form className="flex flex-col gap-1" onSubmit={(event) => void send(event)} noValidate>
            <div className="flex items-end gap-2">
              <label className="sr-only" htmlFor="rm-msg">
                {t('Message')}
              </label>
              <textarea
                id="rm-msg"
                className="textarea min-h-12! flex-1 resize-none"
                rows={2}
                maxLength={2000}
                value={draft}
                placeholder={t('Type a message…')}
                aria-invalid={error ? true : undefined}
                onChange={(event) => setDraft(event.target.value)}
              />
              <button
                type="submit"
                className={`${buttonClass()} size-12! flex-none p-0!`}
                aria-label={t('Send message')}
                disabled={busy}
              >
                <Icon name="send" />
              </button>
            </div>
            {error && (
              <p className="err-msg">
                <Icon name="alert" />
                {tNode(error)}
              </p>
            )}
          </form>
        </>
      )}
      {ending && (
        <ConfirmDialog
          title={t('End this connection?')}
          body={t('You will no longer be able to message each other here.')}
          confirm={t('End connection')}
          tone="danger"
          icon="x"
          onCancel={() => setEnding(false)}
          onConfirm={() => {
            setEnding(false);
            void run(() => api.endRoommateConnection(requestId), 'Connection ended.', {
              keys: [['roommates']],
            }).then((done) => done && onClose());
          }}
        />
      )}
    </Modal>
  );
}

function Connections() {
  const [params, setParams] = useSearchParams();
  const openId = params.get('open');
  const { data, isError, refetch } = useQuery({
    queryKey: REQUESTS_KEY,
    queryFn: api.roommateRequests,
  });

  return (
    <>
      {isError ? (
        <ErrorState
          title={t('Connections could not be loaded.')}
          text={t('Check your internet connection, then try again.')}
          actions={<Button onClick={() => void refetch()}>{t('Try again')}</Button>}
        />
      ) : !data ? (
        <ListSkeleton label={t('Loading connections')} />
      ) : data.connections.length === 0 ? (
        <EmptyState
          icon="users"
          title={t('No connections yet')}
          text={t(
            'When a student accepts your request, or you accept theirs, you can message each other here.',
          )}
        />
      ) : (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {data.connections.map((connection) => (
            <li
              key={connection.id}
              className="list-item flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-card p-4"
            >
              <span className="flex min-w-0 items-center gap-3">
                <Avatar name={connection.other.name} photoUrl={connection.other.photoUrl} />
                <span className="flex min-w-0 flex-col">
                  <b>{connection.other.name}</b>
                  <span className="t-support truncate">
                    {connection.lastMessage
                      ? `${connection.lastMessage.mine ? t('You: ') : ''}${connection.lastMessage.body}`
                      : t('No messages yet')}
                  </span>
                </span>
              </span>
              <Button
                size="sm"
                icon="message"
                onClick={() => setParams({ tab: 'connections', open: connection.id })}
              >
                {t('Open messages')}
              </Button>
            </li>
          ))}
        </ul>
      )}
      {openId && <Thread requestId={openId} onClose={() => setParams({ tab: 'connections' })} />}
    </>
  );
}

export function RoommatesPage() {
  const [params, setParams] = useSearchParams();
  const profile = useQuery({ queryKey: PROFILE_KEY, queryFn: api.roommateProfile });
  const requests = useQuery({
    queryKey: REQUESTS_KEY,
    queryFn: api.roommateRequests,
    enabled: Boolean(profile.data),
  });
  const { run } = useAction();
  const queryClient = useQueryClient();
  const asked = params.get('tab') as Tab | null;
  const tab: Tab = profile.data === null ? 'profile' : (asked ?? 'matches');

  function content() {
    if (profile.isError) {
      return (
        <ErrorState
          title={t('Roommate matching could not be loaded.')}
          text={t('Check your internet connection, then try again.')}
          actions={<Button onClick={() => void profile.refetch()}>{t('Try again')}</Button>}
        />
      );
    }
    if (profile.isPending) return <ListSkeleton label={t('Loading')} />;
    const mine = profile.data;
    if (tab === 'profile') {
      return (
        <section className="panel">
          <h2 className="t-card">
            {mine ? t('Your roommate profile') : t('Create your roommate profile')}
          </h2>
          {mine && (
            <div className="mb-4 flex flex-col gap-2">
              {mine.hidden && (
                <div className="notice warn">
                  <Icon name="eyeoff" />
                  <span>
                    {t('An administrator hid your profile.')} {mine.hiddenReason}
                  </span>
                </div>
              )}
              <Switch
                label={t('Show my profile to other students')}
                hint={
                  mine.status === 'ACTIVE'
                    ? t('Your profile is visible in matches.')
                    : t('Paused: nobody sees your profile, and you can still read your messages.')
                }
                checked={mine.status === 'ACTIVE'}
                onChange={(on) =>
                  void run(
                    () => api.setRoommateStatus(on ? 'ACTIVE' : 'PAUSED'),
                    on ? 'Your profile is visible again.' : 'Your profile is paused.',
                    { keys: [['roommates']] },
                  ).then((saved) => saved && queryClient.setQueryData(PROFILE_KEY, saved))
                }
              />
            </div>
          )}
          <ProfileForm
            key={mine?.updatedAt ?? 'new'}
            profile={mine}
            onSaved={() => setParams({ tab: 'matches' })}
          />
        </section>
      );
    }
    if (tab === 'requests') return <Requests />;
    if (tab === 'connections') return <Connections />;
    return <Matches />;
  }

  return (
    <main className="page" id="main">
      <PageHeader
        title={t('Find a roommate')}
        intro={t(
          'Meet students with a similar budget, area and lifestyle. Messages open only when you both accept.',
        )}
      />
      {profile.data && (
        <div className="mb-4">
          <CountTabs
            label={t('Roommate sections')}
            value={tab}
            options={[
              { value: 'matches', label: 'Matches' },
              { value: 'requests', label: 'Requests' },
              { value: 'connections', label: 'Connections' },
              { value: 'profile', label: 'My profile' },
            ]}
            counts={{
              requests: requests.data?.received.length,
              connections: requests.data?.connections.length,
            }}
            onChange={(value) => setParams({ tab: value })}
          />
        </div>
      )}
      {content()}
    </main>
  );
}

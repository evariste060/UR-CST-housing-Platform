import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  academicYearLabel,
  LIVING_ARRANGEMENT_LABELS,
  LIVING_ARRANGEMENTS,
  recentAcademicYears,
  SCHOOL_LABELS,
  SCHOOLS,
  STUDY_YEAR_LABELS,
  STUDY_YEARS,
  type LivingArrangement,
  type MyStudies,
  type School,
  type StudentHome,
  type StudentHomeInput,
  type StudyYear,
} from '@urcst/shared';
import { useState } from 'react';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { Field } from '../../components/Field';
import { PickGroup } from '../../components/PickGroup';
import { PlaceChips } from '../../components/PlaceChips';
import { ErrorState } from '../../components/StateBlocks';
import { ListSkeleton, PageHeader, serverFields, useAction } from '../../components/Workflow';
import { api } from '../../lib/api';
import { formatRwf } from '../../lib/format';
import { t, tNode } from '../../i18n';

const KEY = ['me', 'studies'];

const RENTED: LivingArrangement[] = ['RENTED_ALONE', 'RENTED_SHARED', 'PRIVATE_HOSTEL'];

function StudiesForm({ data }: { data: MyStudies }) {
  const [school, setSchool] = useState<School | undefined>(data.school ?? undefined);
  const [programme, setProgramme] = useState(data.programme ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { busy, run } = useAction();
  const queryClient = useQueryClient();

  async function save() {
    if (!school) {
      setErrors({ school: 'Choose your school.' });
      return;
    }
    setErrors({});
    const saved = await run(
      () =>
        api.saveStudies({ school, programme }).catch((error: unknown) => {
          setErrors(serverFields(error));
          throw error;
        }),
      t('Your studies are saved.'),
    );
    if (saved) queryClient.setQueryData(KEY, saved);
  }

  return (
    <section className="panel flex flex-col gap-4" aria-labelledby="studies-title">
      <h2 className="t-card m-0" id="studies-title">
        {t('What you study')}
      </h2>
      <PickGroup
        label="School"
        value={school}
        none={t('Not chosen yet')}
        options={SCHOOLS.map((value) => ({ value, label: SCHOOL_LABELS[value] }))}
        onChange={setSchool}
        error={errors.school}
      />
      <Field
        id="programme"
        label={t('Programme (optional)')}
        value={programme}
        onChange={setProgramme}
        maxLength={120}
        placeholder={t('For example: BSc in Civil Engineering')}
        error={errors.programme}
      />
      <div>
        <Button icon="check" onClick={() => void save()} disabled={busy}>
          {t('Save my studies')}
        </Button>
      </div>
    </section>
  );
}

function HomeForm({
  academicYear,
  home,
  onDone,
}: {
  academicYear: string;
  home: StudentHome | undefined;
  onDone: () => void;
}) {
  const [studyYear, setStudyYear] = useState<StudyYear | undefined>(home?.studyYear);
  const [areaCode, setAreaCode] = useState<string | null>(home?.areaCode ?? null);
  const [arrangement, setArrangement] = useState<LivingArrangement | undefined>(home?.arrangement);
  const [rent, setRent] = useState(home?.rentRwf ? String(home.rentRwf) : '');
  const [found, setFound] = useState<'YES' | 'NO'>(home?.foundOnPlatform ? 'YES' : 'NO');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { busy, run } = useAction();
  const queryClient = useQueryClient();
  const paysRent = arrangement !== undefined && RENTED.includes(arrangement);

  async function save() {
    const next: Record<string, string> = {};
    if (!studyYear) next.studyYear = 'Choose your year of study.';
    if (!areaCode || areaCode.length < 6) next.areaCode = 'Choose at least the cell you live in.';
    if (!arrangement) next.arrangement = 'Choose how you live.';
    const rentValue = rent.trim() ? Number(rent.replace(/[\s,]/g, '')) : null;
    if (paysRent && rentValue !== null && !Number.isInteger(rentValue)) {
      next.rentRwf = 'Write the rent as a number, for example 45000.';
    }
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    const input: StudentHomeInput = {
      studyYear: studyYear!,
      areaCode: areaCode!,
      arrangement: arrangement!,
      rentRwf: paysRent ? rentValue : null,
      foundOnPlatform: found === 'YES',
    };
    const saved = await run(
      () =>
        api.saveHome(academicYear, input).catch((error: unknown) => {
          setErrors(serverFields(error));
          throw error;
        }),
      t('Saved where you lived in {year}.', { year: academicYearLabel(academicYear) }),
    );
    if (saved) {
      queryClient.setQueryData(KEY, saved);
      onDone();
    }
  }

  return (
    <div className="flex flex-col gap-4 border-t border-line pt-4">
      <PickGroup
        compact
        label="Year of study"
        value={studyYear}
        none={t('Not chosen yet')}
        options={STUDY_YEARS.map((value) => ({ value, label: STUDY_YEAR_LABELS[value] }))}
        onChange={setStudyYear}
        error={errors.studyYear}
      />
      <div className="flex flex-col gap-2">
        <h4 className="t-label m-0">{t('Where you lived')}</h4>
        <PlaceChips
          value={areaCode}
          onChange={setAreaCode}
          villageOptional
          error={errors.areaCode}
        />
      </div>
      <PickGroup
        compact
        label="How you lived"
        value={arrangement}
        none={t('Not chosen yet')}
        options={LIVING_ARRANGEMENTS.map((value) => ({
          value,
          label: LIVING_ARRANGEMENT_LABELS[value],
        }))}
        onChange={setArrangement}
        error={errors.arrangement}
      />
      {paysRent && (
        <Field
          id={`rent-${academicYear}`}
          label={t('Your monthly rent in RWF (optional)')}
          value={rent}
          onChange={setRent}
          inputMode="numeric"
          placeholder="45000"
          help={t('What you pay yourself each month. If you share, write your share.')}
          error={errors.rentRwf}
        />
      )}
      <PickGroup
        compact
        label="Did you find this home on this platform?"
        value={found}
        options={[
          { value: 'YES', label: 'Yes' },
          { value: 'NO', label: 'No' },
        ]}
        onChange={setFound}
      />
      <div className="flex flex-wrap gap-2">
        <Button icon="check" onClick={() => void save()} disabled={busy}>
          {t('Save')}
        </Button>
        <Button variant="secondary" onClick={onDone}>
          {t('Cancel')}
        </Button>
      </div>
    </div>
  );
}

function YearCard({ academicYear, home }: { academicYear: string; home: StudentHome | undefined }) {
  const [editing, setEditing] = useState(false);
  const { busy, run } = useAction();
  const queryClient = useQueryClient();
  const label = academicYearLabel(academicYear);

  async function remove(current: StudentHome) {
    const removed = await run(
      () => api.removeHome(academicYear),
      t('Removed where you lived in {year}.', { year: label }),
      {
        undo: () =>
          void api
            .saveHome(academicYear, {
              studyYear: current.studyYear,
              areaCode: current.areaCode,
              arrangement: current.arrangement,
              rentRwf: current.rentRwf,
              foundOnPlatform: current.foundOnPlatform,
            })
            .then((restored) => queryClient.setQueryData(KEY, restored)),
      },
    );
    if (removed) queryClient.setQueryData(KEY, removed);
  }

  return (
    <li className="list-item flex flex-col gap-3 rounded-lg border border-line bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h3 className="t-card m-0">{t('Academic year {year}', { year: label })}</h3>
          {home ? (
            <>
              <span>
                <b>{tNode(STUDY_YEAR_LABELS[home.studyYear])}</b> · {home.place}
              </span>
              <span className="t-support">
                {tNode(LIVING_ARRANGEMENT_LABELS[home.arrangement])}
                {home.rentRwf !== null && ` · ${formatRwf(home.rentRwf)} ${t('a month')}`}
              </span>
              {home.foundOnPlatform && (
                <span>
                  <Badge tone="available" icon="check">
                    {t('Found on this platform')}
                  </Badge>
                </span>
              )}
            </>
          ) : (
            <span className="t-support">{t('Not filled in yet.')}</span>
          )}
        </div>
        {!editing && (
          <span className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant={home ? 'secondary' : 'primary'}
              icon={home ? 'edit' : 'plus'}
              onClick={() => setEditing(true)}
              aria-label={
                home
                  ? t('Change where you lived in {year}', { year: label })
                  : t('Add where you lived in {year}', { year: label })
              }
            >
              {home ? t('Change') : t('Add')}
            </Button>
            {home && (
              <Button
                size="sm"
                variant="danger-outline"
                icon="trash"
                disabled={busy}
                onClick={() => void remove(home)}
                aria-label={t('Remove where you lived in {year}', { year: label })}
              >
                {t('Remove')}
              </Button>
            )}
          </span>
        )}
      </div>
      {editing && (
        <HomeForm academicYear={academicYear} home={home} onDone={() => setEditing(false)} />
      )}
    </li>
  );
}

export function StudiesPage() {
  const { data, isError, refetch } = useQuery({ queryKey: KEY, queryFn: api.myStudies });

  function content() {
    if (isError) {
      return (
        <ErrorState
          title={t('Your studies could not be loaded.')}
          text={t('Check your internet connection, then try again.')}
          actions={<Button onClick={() => void refetch()}>{t('Try again')}</Button>}
        />
      );
    }
    if (!data) return <ListSkeleton label={t('Loading your studies')} />;
    return (
      <div className="flex flex-col gap-5">
        <StudiesForm data={data} />
        <section className="flex flex-col gap-3" aria-labelledby="homes-title">
          <div>
            <h2 className="t-card m-0" id="homes-title">
              {t('Where you lived each year')}
            </h2>
            <p className="t-support m-0">
              {t('Add one home for each academic year (September to August).')}
            </p>
          </div>
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {recentAcademicYears().map((year) => (
              <YearCard
                key={year}
                academicYear={year}
                home={data.homes.find(({ academicYear }) => academicYear === year)}
              />
            ))}
          </ul>
        </section>
      </div>
    );
  }

  return (
    <main className="page" id="main">
      <PageHeader
        title="Studies and home"
        intro="Tell the UR-CST housing team what you study and where you live. Only administrators see it, in reports that help plan student housing. Landlords and other students never see it."
      />
      {content()}
    </main>
  );
}

import type { ApplicationScope } from '@urcst/shared';
import { Link } from 'react-router-dom';
import { ApplicationCard } from '../../components/ApplicationCard';
import { buttonClass } from '../../components/Button';
import { LIST_PAGE_SIZE, ScopedList } from '../../components/ScopedList';
import { PageHeader } from '../../components/Workflow';
import { api } from '../../lib/api';
import { t } from '../../i18n';

const SCOPES: { value: ApplicationScope; label: string }[] = [
  { value: 'open', label: 'Open' },
  { value: 'action', label: 'Needs your answer' },
  { value: 'closed', label: 'Closed' },
  { value: 'all', label: 'All' },
];

const FIND = (
  <Link className={buttonClass()} to="/search">
    {t('Find housing')}
  </Link>
);

export function StudentApplicationsPage() {
  return (
    <main className="page" id="main">
      <PageHeader
        title={t('My applications')}
        intro={t(
          'Rooms you have applied for. Applying never reserves a room, takes payment or makes a contract.',
        )}
      />
      <ScopedList
        queryKey={['applications', 'mine']}
        scopes={SCOPES}
        defaultScope="open"
        load={(scope, page) => api.myApplications(scope, page, LIST_PAGE_SIZE)}
        render={(application, open, listKey) => (
          <ApplicationCard
            key={application.id}
            application={application}
            side="STUDENT"
            open={open}
            listKey={listKey}
          />
        )}
        empty={{
          open: {
            title: t('No open applications'),
            text: t('Open a listing and choose "Apply" to tell the landlord you want the room.'),
            action: FIND,
          },
          action: {
            title: t('Nothing needs your answer'),
            text: t('Questions from landlords appear here.'),
          },
          closed: {
            title: t('No closed applications'),
            text: t('Declined, withdrawn and finished applications appear here.'),
          },
          all: {
            title: t('No applications yet'),
            text: t('Open a listing and choose "Apply" to tell the landlord you want the room.'),
            action: FIND,
          },
        }}
        noun={t('applications')}
        label={t('Applications')}
      />
    </main>
  );
}

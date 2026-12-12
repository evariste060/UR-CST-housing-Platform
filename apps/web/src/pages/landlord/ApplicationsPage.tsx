import type { ApplicationScope } from '@urcst/shared';
import { ApplicationCard } from '../../components/ApplicationCard';
import { LIST_PAGE_SIZE, ScopedList } from '../../components/ScopedList';
import { PageHeader } from '../../components/Workflow';
import { api } from '../../lib/api';
import { t } from '../../i18n';

const SCOPES: { value: ApplicationScope; label: string }[] = [
  { value: 'action', label: 'Needs your answer' },
  { value: 'open', label: 'Open' },
  { value: 'closed', label: 'Closed' },
  { value: 'all', label: 'All' },
];

export function LandlordApplicationsPage() {
  return (
    <main className="page" id="main">
      <PageHeader
        title={t('Housing applications')}
        intro={t(
          'Students who want to rent your rooms. Accepting does not change the room’s availability or make a contract.',
        )}
      />
      <ScopedList
        queryKey={['applications', 'landlord']}
        scopes={SCOPES}
        defaultScope="action"
        load={(scope, page) => api.landlordApplications(scope, page, LIST_PAGE_SIZE)}
        render={(application, open, listKey) => (
          <ApplicationCard
            key={application.id}
            application={application}
            side="LANDLORD"
            open={open}
            listKey={listKey}
          />
        )}
        empty={{
          action: {
            title: t('Nothing needs your answer'),
            text: t('New applications appear here.'),
          },
          open: {
            title: t('No open applications'),
            text: t('Applications you are still deciding on appear here.'),
          },
          closed: {
            title: t('No closed applications'),
            text: t('Declined, withdrawn and finished applications appear here.'),
          },
          all: {
            title: t('No applications yet'),
            text: t('When a student applies for one of your listings, it appears here.'),
          },
        }}
        noun={t('applications')}
        label={t('Applications')}
      />
    </main>
  );
}

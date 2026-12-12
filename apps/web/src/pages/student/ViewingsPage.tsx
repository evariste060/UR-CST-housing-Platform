import type { ViewingScope } from '@urcst/shared';
import { Link } from 'react-router-dom';
import { buttonClass } from '../../components/Button';
import { LIST_PAGE_SIZE, ScopedList } from '../../components/ScopedList';
import { ViewingCard } from '../../components/ViewingCard';
import { PageHeader } from '../../components/Workflow';
import { api } from '../../lib/api';
import { t } from '../../i18n';

const SCOPES: { value: ViewingScope; label: string }[] = [
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'requests', label: 'Waiting for an answer' },
  { value: 'past', label: 'Past' },
  { value: 'all', label: 'All' },
];

const FIND = (
  <Link className={buttonClass()} to="/search">
    {t('Find housing')}
  </Link>
);

export function StudentViewingsPage() {
  return (
    <main className="page" id="main">
      <PageHeader
        title={t('My viewings')}
        intro={t(
          'Visits you have asked for. All times are Kigali time. A viewing never reserves a room.',
        )}
      />
      <ScopedList
        queryKey={['viewings', 'mine']}
        scopes={SCOPES}
        defaultScope="upcoming"
        load={(scope, page) => api.myViewings(scope, page, LIST_PAGE_SIZE)}
        render={(viewing, open, listKey) => (
          <ViewingCard
            key={viewing.id}
            viewing={viewing}
            side="STUDENT"
            open={open}
            listKey={listKey}
          />
        )}
        empty={{
          upcoming: {
            title: t('No upcoming viewings'),
            text: t('Open a listing and choose "Book a viewing" to visit it.'),
            action: FIND,
          },
          requests: {
            title: t('Nothing waiting'),
            text: t('Viewings waiting for the landlord or for you appear here.'),
          },
          past: {
            title: t('No past viewings'),
            text: t('Finished, cancelled and declined viewings appear here.'),
          },
          all: {
            title: t('No viewings yet'),
            text: t('Open a listing and choose "Book a viewing" to visit it.'),
            action: FIND,
          },
        }}
        noun={t('viewings')}
        label={t('Viewings')}
      />
    </main>
  );
}

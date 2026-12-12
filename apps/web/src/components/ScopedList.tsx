import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CountTabs } from '../admin/Tabs';
import { t, tNode } from '../i18n';
import { Button } from './Button';
import { Pagination } from './Pagination';
import { EmptyState, ErrorState } from './StateBlocks';
import { ListSkeleton } from './Workflow';

export const LIST_PAGE_SIZE = 10;

interface Page<T> {
  items: T[];
  total: number;
  counts?: object;
}

/**
 * A list with pick-one tabs, kept in the address so a notification link opens the right item:
 * `?scope=` picks the tab and `?open=` highlights an item.
 */
export function ScopedList<S extends string, T extends { id: string }>({
  queryKey,
  scopes,
  defaultScope,
  load,
  render,
  empty,
  noun,
  label,
}: {
  queryKey: string[];
  scopes: { value: S; label: string }[];
  defaultScope: S;
  load: (scope: S, page: number) => Promise<Page<T>>;
  render: (item: T, open: boolean, listKey: unknown[]) => ReactNode;
  empty: Record<S, { title: string; text: string; action?: ReactNode }>;
  noun: string;
  label: string;
}) {
  const [params, setParams] = useSearchParams();
  const asked = params.get('scope') as S | null;
  const openId = params.get('open');
  // An item opened from a notification may sit in any tab, so start on "all" when it is offered.
  const fallback =
    openId && scopes.some(({ value }) => value === 'all') ? ('all' as S) : defaultScope;
  const scope = asked && scopes.some(({ value }) => value === asked) ? asked : fallback;
  const page = Math.max(1, Number(params.get('page')) || 1);
  const listKey = [...queryKey, scope, page];
  const { data, isError, refetch } = useQuery({
    queryKey: listKey,
    queryFn: () => load(scope, page),
    placeholderData: keepPreviousData,
  });

  function content() {
    if (isError) {
      return (
        <ErrorState
          icon="wifi"
          title={t('This list could not be loaded.')}
          text={t('Check your internet connection, then try again.')}
          actions={
            <Button icon="refresh" onClick={() => void refetch()}>
              {t('Try again')}
            </Button>
          }
        />
      );
    }
    if (!data) return <ListSkeleton label={t('Loading')} />;
    if (data.items.length === 0) {
      const { title, text, action } = empty[scope];
      return <EmptyState title={title} text={text} actions={action} />;
    }
    return (
      <div className="flex flex-col gap-4">
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {data.items.map((item) => render(item, item.id === openId, listKey))}
        </ul>
        {data.total > LIST_PAGE_SIZE && (
          <Pagination
            page={page}
            pageSize={LIST_PAGE_SIZE}
            total={data.total}
            noun={noun}
            label={label}
            onChange={(next) => setParams({ scope, page: String(next) })}
          />
        )}
      </div>
    );
  }

  return (
    <>
      <div className="mb-4">
        <CountTabs
          label={tNode(label)}
          value={scope}
          options={scopes}
          counts={data?.counts as Partial<Record<S, number>> | undefined}
          onChange={(value) => setParams({ scope: value })}
        />
      </div>
      {content()}
    </>
  );
}

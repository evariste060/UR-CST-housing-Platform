import { useQuery } from '@tanstack/react-query';
import type { AreaDto } from '@urcst/shared';
import { api } from './api';

/** Official places never change while the app is open. */
const FOREVER = Number.POSITIVE_INFINITY;

/** The places inside `parent`, or the provinces when it is undefined. Skipped when `parent` is null. */
export function useAreaChildren(
  parent: string | null | undefined,
  scope: 'neighbourhoods' | 'all' = 'neighbourhoods',
) {
  return useQuery({
    queryKey: ['areas', scope, parent ?? 'top'],
    queryFn: async () => (await api.areas(parent ?? undefined, scope)).items,
    enabled: parent !== null,
    staleTime: FOREVER,
  });
}

/** A place and every place above it, largest first. */
export function useAreaPath(code: string | null) {
  return useQuery({
    queryKey: ['area-path', code],
    queryFn: async () => (await api.areaPath(code as string)).items,
    enabled: code !== null,
    staleTime: FOREVER,
  });
}

/** "Imena, Kiyovu, Nyarugenge, Nyarugenge": village up to district, as people say it. */
export function placeLine(path: AreaDto[]) {
  return path
    .filter(({ level }) => level !== 'PROVINCE')
    .map(({ name }) => name)
    .reverse()
    .join(', ');
}

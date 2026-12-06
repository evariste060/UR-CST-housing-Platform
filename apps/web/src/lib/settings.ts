import { useQuery } from '@tanstack/react-query';
import { api } from './api';

const FIVE_MINUTES = 5 * 60_000;

/** The site announcement and the support contact. Every page can show them. */
export function usePublicSettings() {
  return useQuery({
    queryKey: ['settings'],
    queryFn: api.settings,
    staleTime: FIVE_MINUTES,
    retry: false,
  });
}

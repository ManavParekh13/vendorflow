import { useQuery } from '@tanstack/react-query';
import { api, unwrap } from '@/lib/api';

// Also wakes a sleeping API host before the user submits the form.
export const useHealth = () =>
  useQuery({
    queryKey: ['health'],
    queryFn: () => unwrap(api.get('/health')),
    retry: 4,
    retryDelay: (attempt) => Math.min(2_000 * 2 ** attempt, 15_000),
    staleTime: 60_000,
  });

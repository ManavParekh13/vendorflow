import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api, unwrap } from '@/lib/api';

// Drops empty filters so they never reach the strict query validators.
const clean = (params) =>
  Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== 'ALL'),
  );

/** Paginated list with filters; changing a filter returns to page 1. */
export function useList(path, initialFilters = {}, { limit = 20 } = {}) {
  const [filters, setFilters] = useState(initialFilters);
  const [page, setPage] = useState(1);
  const params = clean({ ...filters, page, limit });
  const query = useQuery({
    queryKey: [path, params],
    queryFn: () => unwrap(api.get(path, { params })),
    placeholderData: keepPreviousData,
  });
  const setFilter = (key, value) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  };
  return { query, filters, setFilter, setPage };
}

/** Every option for a picker (up to the API's 100-row cap). */
export const useOptions = (path, params, enabled = true) =>
  useQuery({
    queryKey: [path, 'options', params],
    queryFn: () =>
      unwrap(api.get(path, { params: { ...params, limit: 100 } })).then((d) => d.items),
    enabled,
  });

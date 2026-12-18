import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { apiError } from '@/lib/api';

/**
 * Wraps useMutation: refreshes the listed query keys on success and shows the server's message on
 * failure. Callers disable their buttons with `isPending`, so a slow request cannot be sent twice.
 */
export function useApiMutation({
  mutationFn,
  invalidate = [],
  success,
  onSuccess,
  toastErrors = true,
}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: async (data, variables) => {
      await Promise.all(invalidate.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
      if (success) toast.success(typeof success === 'function' ? success(data) : success);
      onSuccess?.(data, variables);
    },
    onError: (error) => toastErrors && toast.error(apiError(error).message),
  });
}

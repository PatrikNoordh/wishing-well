import type { QueryClient, QueryKey } from '@tanstack/react-query';

/**
 * Reads again after a write, without being waited for, so a slow read holds up nothing.
 *
 * A read already on its way may have been answered before the write, so it is cancelled first.
 * TanStack Query only does that itself for a query that has data: a first read would go on, and
 * its old answer would count as fresh.
 */
export function readAgain(queryClient: QueryClient, ...queryKeys: QueryKey[]) {
  for (const queryKey of queryKeys) {
    void queryClient.cancelQueries({ queryKey });
    void queryClient.invalidateQueries({ queryKey });
  }
}

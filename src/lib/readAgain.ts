import type { QueryClient, QueryKey } from '@tanstack/react-query';

/**
 * Reads again after a write. Resolves when the new reads have arrived or failed.
 *
 * A read already on its way may have been answered before the write, so it is cancelled first.
 * TanStack Query only does that itself for a query that has data: a first read would go on, and
 * its old answer would count as fresh.
 */
export function readAndWait(queryClient: QueryClient, ...queryKeys: QueryKey[]) {
  return Promise.all(
    queryKeys.map((queryKey) => {
      void queryClient.cancelQueries({ queryKey });
      return queryClient.invalidateQueries({ queryKey });
    }),
  );
}

/** The same without being waited for, so a slow read holds up nothing. */
export function readAgain(queryClient: QueryClient, ...queryKeys: QueryKey[]) {
  void readAndWait(queryClient, ...queryKeys);
}

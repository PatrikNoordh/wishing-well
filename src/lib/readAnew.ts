import type { QueryClient, RefetchQueryFilters } from '@tanstack/react-query';

/**
 * Asks for everything that matches again, and only the new answers count: a read already on its
 * way may have been answered before what somebody else changed. What is on screen stays until
 * an answer is here, and stays if there is none. Resolves when the new reads have arrived or
 * failed, or have been replaced in their turn.
 */
export function readAnew(queryClient: QueryClient, filters: RefetchQueryFilters) {
  // Cancelled first: TanStack Query's own `cancelRefetch` leaves a first read running.
  void queryClient.cancelQueries(filters);
  return queryClient.refetchQueries(filters);
}

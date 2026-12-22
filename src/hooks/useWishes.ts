import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/contexts/AuthContext';
import {
  createWish,
  fetchWish,
  fetchWishes,
  updateWish,
  type NewWish,
  type WishChanges,
} from '@/lib/api/wishes';
import { queryKeys } from '@/lib/queryKeys';
import { readAgain } from '@/lib/readAgain';

export function useWishes(ownerId: string) {
  const { userId } = useAuth();
  return useQuery({
    queryKey: queryKeys.wishes(userId, ownerId),
    queryFn: () => fetchWishes(ownerId),
  });
}

/** `data` is null when the wish is gone or no longer shared. */
export function useWish(wishId: string) {
  const { userId } = useAuth();
  return useQuery({ queryKey: queryKeys.wish(userId, wishId), queryFn: () => fetchWish(wishId) });
}

export function useCreateWish() {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (wish: NewWish) => createWish(wish),
    // Also after a failure: the write may have gone through though its answer was lost.
    onSettled: () => readAgain(queryClient, queryKeys.wishes(userId, userId)),
  });
}

export function useUpdateWish() {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    // Lets useMyAudiences see that a write is on its way.
    mutationKey: queryKeys.wishes(userId, userId),
    mutationFn: ({ wishId, changes }: { wishId: string; changes: WishChanges }) =>
      updateWish(wishId, changes),
    // Also after a failure, as above. The reads start before the write counts as done, so
    // nothing shows old data as known.
    onSettled: (_wish, _error, { wishId }) =>
      readAgain(queryClient, queryKeys.wishes(userId, userId), queryKeys.wish(userId, wishId)),
  });
}

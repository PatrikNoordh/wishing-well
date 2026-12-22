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
    // The read after it starts here and is not waited for: a write is done when it is answered.
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.wishes(userId, userId) });
    },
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
    // Also after a failure: the write may have gone through though its answer was lost. The
    // reads start before the write counts as done, so nothing shows old data as known, and are
    // not waited for, so a slow one holds up nothing.
    onSettled: (_wish, _error, { wishId }) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.wishes(userId, userId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.wish(userId, wishId) });
    },
  });
}

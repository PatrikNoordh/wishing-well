import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';

import { useAuth } from '@/contexts/AuthContext';
import {
  createWish,
  deleteWish,
  fetchWish,
  fetchWishes,
  updateWish,
  type NewWish,
  type WishChanges,
} from '@/lib/api/wishes';
import { ApiError, SharingChangedError } from '@/lib/api/errors';
import { deletePhoto } from '@/lib/api/photos';
import { watchSession } from '@/lib/api/session';
import type { Wish } from '@/lib/api/types';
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

/**
 * Shows what a write answered wherever the wish has already been read. `readAgain` comes right
 * after: it stops the reads that would put the old wish back, and who sees it waits for the new.
 */
function showWritten(queryClient: QueryClient, userId: string, written: Wish) {
  queryClient.setQueryData<Wish[]>(queryKeys.wishes(userId, userId), (wishes) =>
    wishes?.map((wish) => (wish.id === written.id ? written : wish)),
  );
  queryClient.setQueryData<Wish | null>(queryKeys.wish(userId, written.id), (wish) =>
    wish ? written : undefined,
  );
}

type Update = {
  wishId: string;
  changes: WishChanges;
  // The audience the wish was read with, when the write sets another.
  audienceWas?: Wish['audience'];
};

export function useUpdateWish() {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    // Lets useMyAudiences see that a write is on its way.
    mutationKey: queryKeys.wishes(userId, userId),
    mutationFn: async ({ wishId, changes, audienceWas }: Update) => {
      if (audienceWas === undefined) return updateWish(wishId, changes);
      const stillSignedIn = watchSession();
      try {
        return await updateWish(wishId, changes, audienceWas);
      } catch (error) {
        // Who sees it was chosen since it was read. That choice stays, and the rest is written.
        if (!(error instanceof SharingChangedError)) throw error;
        if (!stillSignedIn()) throw new ApiError('not_signed_in');
        const { audience: _chosenSince, ...rest } = changes;
        return updateWish(wishId, rest);
      }
    },
    // Also after a failure, as above. The reads start before the write counts as done, so
    // nothing shows old data as known.
    onSettled: (written, _error, { wishId }) => {
      if (written) showWritten(queryClient, userId, written);
      readAgain(queryClient, queryKeys.wishes(userId, userId), queryKeys.wish(userId, wishId));
    },
  });
}

export function useDeleteWish() {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    // Lets useMyAudiences see that a write is on its way.
    mutationKey: queryKeys.wishes(userId, userId),
    // The file first: if it cannot be removed the wish stays, and no file is left that no wish
    // points at. Removing it again is no error, so a retry finishes the job.
    mutationFn: async ({ id, image_path }: Pick<Wish, 'id' | 'image_path'>) => {
      // The row is not deleted once the session that asked is over, as whoever is in now.
      const stillSignedIn = watchSession();
      if (image_path) await deletePhoto(image_path);
      if (!stillSignedIn()) throw new ApiError('not_signed_in');
      await deleteWish(id);
    },
    onSettled: (_data, error, { id, image_path }) => {
      if (!error) {
        queryClient.setQueryData<Wish[]>(queryKeys.wishes(userId, userId), (wishes) =>
          wishes?.filter((wish) => wish.id !== id),
        );
      }
      readAgain(
        queryClient,
        queryKeys.wishes(userId, userId),
        queryKeys.wish(userId, id),
        queryKeys.listItems(userId, userId),
        ...(image_path ? [queryKeys.photoUrl(userId, image_path)] : []),
      );
    },
  });
}

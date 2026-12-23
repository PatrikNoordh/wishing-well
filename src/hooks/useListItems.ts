import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/contexts/AuthContext';
import { ApiError } from '@/lib/api/errors';
import { addListItem, fetchListItems, removeListItem } from '@/lib/api/listItems';
import { watchSession } from '@/lib/api/session';
import { queryKeys } from '@/lib/queryKeys';
import { readAgain } from '@/lib/readAgain';

export function useListItems(ownerId: string) {
  const { userId } = useAuth();
  return useQuery({
    queryKey: queryKeys.listItems(userId, ownerId),
    queryFn: () => fetchListItems(ownerId),
  });
}

export function useAddListItem() {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    // Lets useMyAudiences see that a write is on its way.
    mutationKey: queryKeys.listItems(userId, userId),
    mutationFn: (item: Parameters<typeof addListItem>[0]) => addListItem(item),
    // Also after a failure: the write may have gone through though its answer was lost.
    onSettled: () => readAgain(queryClient, queryKeys.listItems(userId, userId)),
  });
}

type Item = Parameters<typeof addListItem>[0];

export type Filing = { add: Item[]; remove: Item[] };

/**
 * Several wishes in and out of categories, one write at a time, stopping at the first that
 * fails. Taking out comes first, so that half way too few see a wish and never too many.
 */
export function useFileWishes() {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: queryKeys.listItems(userId, userId),
    mutationFn: async ({ add, remove }: Filing) => {
      // Nothing more is written once the session that asked is over, as whoever is in now.
      const stillSignedIn = watchSession();
      const writes = [
        ...remove.map((item) => () => removeListItem(item)),
        ...add.map((item) => () => addListItem(item)),
      ];
      for (const write of writes) {
        if (!stillSignedIn()) throw new ApiError('not_signed_in');
        await write();
      }
    },
    // The lists and wishes too: a write is refused for one deleted on another phone, and it
    // has to leave the sheet before the next try.
    onSettled: (_data, _error, { add, remove }) =>
      readAgain(
        queryClient,
        queryKeys.listItems(userId, userId),
        queryKeys.lists(userId, userId),
        queryKeys.wishes(userId, userId),
        ...[...add, ...remove].map((item) => queryKeys.wish(userId, item.wish_id)),
      ),
  });
}

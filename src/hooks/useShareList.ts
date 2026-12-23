import { useMutation, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/contexts/AuthContext';
import { ApiError } from '@/lib/api/errors';
import { fetchList, updateListShare } from '@/lib/api/lists';
import { addListShare, fetchListShares, removeListShare } from '@/lib/api/listShares';
import { watchSession } from '@/lib/api/session';
import { queryKeys } from '@/lib/queryKeys';
import { readAgain } from '@/lib/readAgain';
import { shareWrites, type ShareChoice } from '@/lib/sharing';

/** The list was found shared by link, and nobody has said that the link may end. */
export class LinkStillOnError extends Error {}

type Sharing = {
  listId: string;
  choice: ShareChoice;
  // The chosen contacts, for `choice` 'people'.
  people: readonly string[];
  mayEndLink: boolean;
};

/** Shares one of my lists: several writes, one at a time, stopping at the first that fails. */
export function useShareList() {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    // Lets useMyAudiences see that a write is on its way.
    mutationKey: queryKeys.lists(userId, userId),
    mutationFn: async ({ listId, choice, people, mayEndLink }: Sharing) => {
      // Nothing more is written once the session that asked is over, as whoever is in now.
      const stillSignedIn = watchSession();
      // Both are read first: what was on screen may be old, and a try whose answer was lost
      // may have written some of it.
      const list = await fetchList(listId);
      if (!list) throw new ApiError('not_allowed');
      const rows = await fetchListShares(listId);
      if (list.share === 'link' && choice !== 'link' && !mayEndLink) throw new LinkStillOnError();

      const chosen = rows.map((row) => row.person_id);
      for (const write of shareWrites({ share: list.share, chosen }, choice, people)) {
        if (!stillSignedIn()) throw new ApiError('not_signed_in');
        if (write.kind === 'share') await updateListShare(listId, write.share);
        else {
          const row = { list_id: listId, person_id: write.personId };
          await (write.kind === 'add' ? addListShare(row) : removeListShare(row));
        }
      }
    },
    // Also after a failure. The contacts too: a write is refused for one removed on another
    // phone, and they have to leave the sheet before the next try.
    onSettled: (_data, _error, { listId }) =>
      readAgain(
        queryClient,
        queryKeys.lists(userId, userId),
        queryKeys.list(userId, listId),
        queryKeys.listShares(userId),
        queryKeys.contacts(userId),
        queryKeys.listItems(userId, userId),
      ),
  });
}

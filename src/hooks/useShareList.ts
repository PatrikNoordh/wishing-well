import { useMutation, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/contexts/AuthContext';
import { ApiError, SharingChangedError } from '@/lib/api/errors';
import { fetchList, updateListShare } from '@/lib/api/lists';
import { addListShare, fetchListShares, removeListShare } from '@/lib/api/listShares';
import { watchSession } from '@/lib/api/session';
import { queryKeys } from '@/lib/queryKeys';
import { readAgain } from '@/lib/readAgain';
import {
  choiceOf,
  sameIds,
  shareWrites,
  ticked,
  type ShareChoice,
  type Ticks,
  ownChoice,
  standsOn,
} from '@/lib/sharing';

/** The list was found shared by link, and nobody has said that the link may end. */
export class LinkStillOnError extends Error {}

type Sharing = {
  listId: string;
  choice: ShareChoice;
  // What was tapped, and everyone the sheet showed as chosen with it: the two differ from what
  // is read when the sheet was behind.
  ticks: Ticks;
  people: readonly string[];
  // The list's own choice as the sheet showed it: ownChoice().
  seen: string;
  mayEndLink: boolean;
};

/** Shares one of my lists: several writes, one at a time, stopping at the first that fails. */
export function useShareList() {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    // Lets useMyAudiences see that a write is on its way.
    mutationKey: queryKeys.lists(userId, userId),
    mutationFn: async ({ listId, choice, ticks, people, seen, mayEndLink }: Sharing) => {
      // Nothing more is written once the session that asked is over, as whoever is in now.
      const stillSignedIn = watchSession();
      // Both are read first: what was on screen may be old, and a try whose answer was lost
      // may have written some of it.
      const list = await fetchList(listId);
      if (!list) throw new ApiError('not_allowed');
      const rows = await fetchListShares(listId);
      if (list.share === 'link' && choice !== 'link' && !mayEndLink) throw new LinkStillOnError();

      const chosen = rows.map((row) => row.person_id);
      // Nothing is written over a choice the sheet did not show, and only what was tapped is
      // changed. Where that is not what the sheet said, nothing is written either.
      const wanted = ticked(chosen, ticks);
      const asked = choice === 'onlyMe' ? 'private' : ownChoice(choice, wanted);
      if (
        !standsOn(ownChoice(list.share, chosen), seen, asked) ||
        (choice === 'people' && !sameIds(wanted, people))
      ) {
        throw new SharingChangedError();
      }

      for (const write of shareWrites({ share: list.share, chosen }, choice, wanted)) {
        if (!stillSignedIn()) throw new ApiError('not_signed_in');
        // Only while the list has not been written to since it was read: a choice saved
        // meanwhile is not written over, and a link made since is not ended unasked.
        if (write.kind === 'share') {
          const read = { share: list.share, updated_at: list.updated_at };
          await updateListShare(listId, write.share, read);
        } else {
          const row = { list_id: listId, person_id: write.personId };
          await (write.kind === 'add' ? addListShare(row) : removeListShare(row));
        }
      }

      // It closes as saved only if the list now is what the sheet said.
      const after = await fetchList(listId);
      const left = (await fetchListShares(listId)).map((row) => row.person_id);
      if (!after || choiceOf(after.share) !== choice) throw new SharingChangedError();
      if (choice === 'people' && !sameIds(left, people)) throw new SharingChangedError();
    },
    // Without network it fails at once and says so, and is not sent later on its own.
    networkMode: 'always',
    // Also after a failure. The contacts too: a write is refused for one removed on another
    // phone, and they have to leave the sheet before the next try. The link, and those who have
    // opened it, are made and removed by the write.
    onSettled: (_data, _error, { listId }) =>
      readAgain(
        queryClient,
        queryKeys.lists(userId, userId),
        queryKeys.list(userId, listId),
        queryKeys.listShares(userId),
        queryKeys.contacts(userId),
        queryKeys.listItems(userId, userId),
        queryKeys.listLink(userId, listId),
        queryKeys.listOpeners(userId, listId),
        queryKeys.linkAccess(userId),
      ),
  });
}

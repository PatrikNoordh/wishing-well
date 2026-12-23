import { useMutation, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/contexts/AuthContext';
import { fetchContacts } from '@/lib/api/connections';
import { ApiError, SharingChangedError } from '@/lib/api/errors';
import { fetchListItems } from '@/lib/api/listItems';
import { fetchMyListLinkAccess } from '@/lib/api/listLinkAccess';
import { fetchLists } from '@/lib/api/lists';
import { fetchMyListShares } from '@/lib/api/listShares';
import { watchSession } from '@/lib/api/session';
import type { WishAudienceMode } from '@/lib/api/types';
import { addWishAudience, fetchWishAudience, removeWishAudience } from '@/lib/api/wishAudience';
import { fetchWish, updateWish } from '@/lib/api/wishes';
import { queryKeys, wishWriteScope } from '@/lib/queryKeys';
import { readAgain } from '@/lib/readAgain';
import { ownChoice, standsOn, ticked, type Ticks } from '@/lib/sharing';
import { contactsSeeing, outcomeOf, wishWrites } from '@/lib/wishChoice';

type Choice = {
  wishId: string;
  choice: WishAudienceMode;
  // The boxes tapped under "Only chosen people".
  ticks: Ticks;
  // What the sheet showed the choice to come to: outcomeOf() on what it had read.
  shown: string;
  // The wish's own choice as the sheet showed it: ownChoice().
  seen: string;
};

/** The wish and everything that decides who sees it, as it is now. */
async function readNow(userId: string, wishId: string) {
  // The wish first: its `updated_at` is then no newer than anything read with it.
  const wish = await fetchWish(wishId);
  const [lists, items, shares, audiences, contacts, openers] = await Promise.all([
    fetchLists(userId),
    fetchListItems(userId),
    fetchMyListShares(),
    fetchWishAudience(wishId),
    fetchContacts(),
    fetchMyListLinkAccess(),
  ]);
  // Deleted on another phone.
  if (!wish) throw new ApiError('not_allowed');
  const facts = {
    lists,
    items,
    shares,
    audiences,
    openers,
    contacts: contacts.map(({ person }) => ({ id: person.id, name: person.display_name })),
  };
  return { wish, facts };
}

/** Saves who sees one of my wishes: several writes, one at a time, stopping at the first that fails. */
export function useShareWish(wishId: string) {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    // Lets useMyAudiences see that a write is on its way.
    mutationKey: queryKeys.wishes(userId, userId),
    scope: wishWriteScope(userId, wishId),
    // Without network it fails at once and says so, and is not sent later on its own.
    networkMode: 'always',
    mutationFn: async ({ wishId, choice, ticks, shown, seen }: Choice) => {
      // Nothing more is written once the session that asked is over, as whoever is in now.
      const stillSignedIn = watchSession();
      // Read first: what was on screen may be old, and a try whose answer was lost may have
      // written some of it. Nothing is written over a choice the sheet did not show, nor where
      // the choice made no longer comes to what it showed.
      const { wish, facts } = await readNow(userId, wishId);
      const chosen = facts.audiences.map((row) => row.person_id);
      const people = ticked(contactsSeeing(wish, facts), ticks);
      const asked = choice === 'people' ? ownChoice(choice, people) : choice;
      if (
        !standsOn(ownChoice(wish.audience, chosen), seen, asked) ||
        outcomeOf(wish, choice, ticks, facts) !== shown
      ) {
        throw new SharingChangedError();
      }

      for (const write of wishWrites({ audience: wish.audience, chosen }, choice, people)) {
        if (!stillSignedIn()) throw new ApiError('not_signed_in');
        // Only while the wish has not been written to since it was read: a choice saved
        // meanwhile is not written over.
        if (write.kind === 'audience') {
          const read = { audience: wish.audience, updated_at: wish.updated_at };
          await updateWish(wishId, { audience: write.audience }, read);
        } else {
          const row = { wish_id: wishId, person_id: write.personId };
          await (write.kind === 'add' ? addWishAudience(row) : removeWishAudience(row));
        }
      }

      // It closes as saved only if the wish now is what the sheet said.
      const after = await readNow(userId, wishId);
      if (
        after.wish.audience !== choice ||
        outcomeOf(after.wish, choice, new Map(), after.facts) !== shown
      ) {
        throw new SharingChangedError();
      }
    },
    // Also after a failure, and everything the sheet reads, so that it can be tried again.
    onSettled: (_data, _error, { wishId }) =>
      readAgain(
        queryClient,
        queryKeys.wishes(userId, userId),
        queryKeys.wish(userId, wishId),
        queryKeys.wishAudiences(userId),
        queryKeys.lists(userId, userId),
        queryKeys.listItems(userId, userId),
        queryKeys.listShares(userId),
        queryKeys.linkAccess(userId),
        queryKeys.contacts(userId),
      ),
  });
}

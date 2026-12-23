import { useIsMutating, type QueryObserverResult } from '@tanstack/react-query';

import { useAuth } from '@/contexts/AuthContext';
import { useContacts } from '@/hooks/useContacts';
import { useListItems } from '@/hooks/useListItems';
import { useLists, useMyListShares } from '@/hooks/useLists';
import { useMyWishAudiences } from '@/hooks/useWishAudience';
import type { List, ListShareMode, Wish } from '@/lib/api/types';
import { listAudience, listLine, othersSee, wishAudienceOf } from '@/lib/audience';
import { queryKeys } from '@/lib/queryKeys';

type Read = Pick<QueryObserverResult, 'status' | 'fetchStatus' | 'error'>;

/**
 * Who sees each of the signed-in person's own `wishes` and lists. `source` is the read the
 * wishes came from: their own choice of audience is as old as it is.
 *
 * An answer is given only when every read behind it succeeded and is not being made again, and
 * nothing that decides it is being written. Old data could say "Only me" about a shared wish.
 */
export function useMyAudiences(
  wishes: readonly Wish[],
  source: Read,
  // A photo's write cannot change who sees a wish. Without this it counts all the same, so that
  // no sheet saves while one is on its way.
  { besidesPhoto = false } = {},
) {
  const { userId } = useAuth();
  const lists = useLists(userId);
  const items = useListItems(userId);
  const contacts = useContacts();
  const filing = useIsMutating({ mutationKey: queryKeys.listItems(userId, userId) });
  const changing = useIsMutating({ mutationKey: queryKeys.wishes(userId, userId) });
  const listing = useIsMutating({ mutationKey: queryKeys.lists(userId, userId) });
  const photo = useIsMutating({ mutationKey: queryKeys.photoWrite(userId) });
  const writing = filing + changing + listing + (besidesPhoto ? 0 : photo) > 0;
  const shares = useMyListShares();
  const audiences = useMyWishAudiences();

  const all = [lists, items, contacts, shares, audiences];
  const reads = [source, ...all];
  const notKnown: { kind: 'checking' | 'unknown' } | null =
    writing || reads.some((read) => read.fetchStatus === 'fetching')
      ? { kind: 'checking' }
      : reads.some((read) => read.status !== 'success' || read.fetchStatus !== 'idle')
        ? { kind: 'unknown' }
        : null;
  const sharing = {
    lists: lists.data ?? [],
    items: items.data ?? [],
    shares: shares.data ?? [],
    audiences: audiences.data ?? [],
    contacts: (contacts.data ?? []).map(({ person }) => ({
      id: person.id,
      name: person.display_name,
    })),
  };

  return {
    lists,
    items,
    writing,
    /** What the answers are made from, while all of it is known. */
    facts: notKnown ? undefined : sharing,
    error: all.find((query) => query.isError)?.error ?? null,
    refetch: () => Promise.all(all.map((query) => query.refetch())),
    wishOf: (wish: Wish) => notKnown ?? wishAudienceOf(wish, sharing),
    /** Who would see the wish if it were in these categories and no others. */
    wishIn: (wish: Wish, listIds: readonly string[]) =>
      notKnown ??
      wishAudienceOf(wish, {
        ...sharing,
        items: listIds.map((list_id) => ({ list_id, wish_id: wish.id, created_at: '' })),
      }),
    listOf: (list: List) => notKnown ?? listAudience(list, sharing.shares, sharing.contacts),
    /** The line under a list. `wishes` must be all of mine. */
    lineOf: (list: List) => notKnown ?? listLine(list, wishes, sharing),
    /**
     * Whether others would see wishes of a list once it is shared as `share` with `chosen`.
     * Undefined while that is not known.
     */
    othersSee: (list: List, share: ListShareMode, chosen: readonly string[]) => {
      if (notKnown) return undefined;
      const draft = { ...list, share };
      return othersSee(
        draft,
        wishes,
        {
          ...sharing,
          lists: sharing.lists.map((other) => (other.id === list.id ? draft : other)),
          shares: [
            ...sharing.shares.filter((row) => row.list_id !== list.id),
            ...chosen.map((person_id) => ({ list_id: list.id, person_id })),
          ],
        },
        { besidesAll: !list.is_main },
      );
    },
  };
}

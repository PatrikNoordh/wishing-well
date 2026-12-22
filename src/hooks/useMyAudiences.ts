import { useQueries } from '@tanstack/react-query';

import { useAuth } from '@/contexts/AuthContext';
import { useContacts } from '@/hooks/useContacts';
import { useListItems } from '@/hooks/useListItems';
import { useLists } from '@/hooks/useLists';
import { fetchListShares } from '@/lib/api/listShares';
import type { List, Wish } from '@/lib/api/types';
import { fetchWishAudience } from '@/lib/api/wishAudience';
import { listsAudience, wishAudienceOf } from '@/lib/audience';
import { queryKeys } from '@/lib/queryKeys';

/**
 * Who sees each of the signed-in person's own `wishes` and lists. `wishOf` and `listOf` answer
 * undefined until everything is read: a guess could say "Only me" about a shared wish.
 */
export function useMyAudiences(wishes: readonly Wish[]) {
  const { userId } = useAuth();
  const lists = useLists(userId);
  const items = useListItems(userId);
  const contacts = useContacts();
  // Only the lists and wishes with chosen people have rows to read.
  const shares = useQueries({
    queries: (lists.data ?? [])
      .filter((list) => list.share === 'people')
      .map((list) => ({
        queryKey: queryKeys.listShares(userId, list.id),
        queryFn: () => fetchListShares(list.id),
      })),
  });
  const audiences = useQueries({
    queries: wishes
      .filter((wish) => wish.audience === 'people')
      .map((wish) => ({
        queryKey: queryKeys.wishAudience(userId, wish.id),
        queryFn: () => fetchWishAudience(wish.id),
      })),
  });

  const all = [lists, items, contacts, ...shares, ...audiences];
  const ready = all.every((query) => query.data !== undefined);
  const sharing = {
    lists: lists.data ?? [],
    items: items.data ?? [],
    shares: shares.flatMap((query) => query.data ?? []),
    audiences: audiences.flatMap((query) => query.data ?? []),
    contacts: (contacts.data ?? []).map(({ person }) => ({
      id: person.id,
      name: person.display_name,
    })),
  };

  return {
    lists,
    items,
    error: all.find((query) => query.isError)?.error ?? null,
    refetch: () => Promise.all(all.map((query) => query.refetch())),
    wishOf: (wish: Wish) => (ready ? wishAudienceOf(wish, sharing) : undefined),
    listOf: (list: List) =>
      ready ? listsAudience([list], sharing.shares, sharing.contacts) : undefined,
  };
}

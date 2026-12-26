import type { QueryClient } from '@tanstack/react-query';

import type { Wish } from '@/lib/api/types';
import { queryKeys } from '@/lib/queryKeys';

/**
 * After the contact with a person, or all between the two, has ended: what is held about them is
 * thrown away, so it is not shown while it is read again. That includes my contacts, the lists
 * I opened by link and my reservations, where their name and wishes are. A reset also cancels a
 * read on its way, which could put the old answer back.
 */
export function forgetPerson(queryClient: QueryClient, userId: string, personId: string) {
  // Theirs among the wishes that have been opened, each held under its own id.
  const opened = queryClient
    .getQueriesData<Wish | null>({ queryKey: queryKeys.allWishes(userId) })
    .flatMap(([key, wish]) => (wish?.owner_id === personId ? [key] : []));
  const held = [
    ...opened,
    queryKeys.profile(userId, personId),
    queryKeys.lists(userId, personId),
    queryKeys.wishes(userId, personId),
    queryKeys.listItems(userId, personId),
    queryKeys.reservations(userId, personId),
    queryKeys.contacts(userId),
    queryKeys.openedLists(userId),
    queryKeys.myReservations(userId),
  ];
  held.forEach((queryKey) => void queryClient.resetQueries({ queryKey }));
}

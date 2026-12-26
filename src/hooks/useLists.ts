import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';

import { useAuth } from '@/contexts/AuthContext';
import { createList, deleteList, fetchList, fetchLists, renameList } from '@/lib/api/lists';
import { ApiError } from '@/lib/api/errors';
import { fetchMyListShares } from '@/lib/api/listShares';
import { fetchMyListLinkAccess, fetchOpenedLists } from '@/lib/api/listLinkAccess';
import { watchSession } from '@/lib/api/session';
import type { List } from '@/lib/api/types';
import { isSameCategoryName } from '@/lib/categoryName';
import { queryKeys } from '@/lib/queryKeys';
import { readAgain } from '@/lib/readAgain';

export function useLists(ownerId: string) {
  const { userId } = useAuth();
  return useQuery({
    queryKey: queryKeys.lists(userId, ownerId),
    queryFn: () => fetchLists(ownerId),
  });
}

export function useList(listId: string) {
  const { userId } = useAuth();
  return useQuery({ queryKey: queryKeys.list(userId, listId), queryFn: () => fetchList(listId) });
}

/** The chosen people of all my lists. */
export function useMyListShares() {
  const { userId } = useAuth();
  return useQuery({ queryKey: queryKeys.listShares(userId), queryFn: fetchMyListShares });
}

/** Who has opened the links of all my lists. */
export function useMyListLinkAccess() {
  const { userId } = useAuth();
  return useQuery({ queryKey: queryKeys.linkAccess(userId), queryFn: fetchMyListLinkAccess });
}

/** The lists of others that I have opened by link. */
export function useOpenedLists() {
  const { userId } = useAuth();
  return useQuery({ queryKey: queryKeys.openedLists(userId), queryFn: fetchOpenedLists });
}

/**
 * Shows what a write did to my lists at once. The reads that follow are the truth, and who sees
 * what waits for them.
 */
function showLists(queryClient: QueryClient, userId: string, change: (lists: List[]) => List[]) {
  queryClient.setQueryData<List[]>(queryKeys.lists(userId, userId), (lists) =>
    lists ? change(lists) : undefined,
  );
}

// Also after a failure: the write may have gone through though its answer was lost.
function readMyLists(queryClient: QueryClient, userId: string) {
  readAgain(queryClient, queryKeys.lists(userId, userId), queryKeys.listItems(userId, userId));
}

export function useCreateList() {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    // Lets useMyAudiences see that a write is on its way.
    mutationKey: queryKeys.lists(userId, userId),
    // My lists are read first: a try whose answer was lost may have made it, and a second one
    // of the same name must not follow.
    mutationFn: async (title: string) => {
      // Nothing is written once the session that asked is over, as whoever is in now.
      const stillSignedIn = watchSession();
      const mine = await fetchLists(userId);
      if (!stillSignedIn()) throw new ApiError('not_signed_in');
      return (
        mine.find((list) => list.title !== null && isSameCategoryName(list.title, title)) ??
        createList(title)
      );
    },
    onSettled: (made) => {
      if (made) {
        showLists(queryClient, userId, (lists) => [
          ...lists.filter((list) => list.id !== made.id),
          made,
        ]);
      }
      readMyLists(queryClient, userId);
    },
  });
}

/** Another category already has the name, as made or renamed on another phone. */
export class NameTakenError extends Error {}

export function useRenameList() {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: queryKeys.lists(userId, userId),
    // My lists are read first: what was on screen may not have the name another phone just took.
    mutationFn: async ({ listId, title }: { listId: string; title: string }) => {
      // Nothing is written once the session that asked is over, as whoever is in now.
      const stillSignedIn = watchSession();
      // Lists that cannot be read do not stop a rename, such as back after a lost answer.
      const mine = await fetchLists(userId).catch(() => []);
      if (!stillSignedIn()) throw new ApiError('not_signed_in');
      const taken = mine.some(
        (list) =>
          list.id !== listId && list.title !== null && isSameCategoryName(list.title, title),
      );
      if (taken) throw new NameTakenError();
      return renameList(listId, title);
    },
    onSettled: (renamed) => {
      if (renamed) {
        showLists(queryClient, userId, (lists) =>
          lists.map((list) => (list.id === renamed.id ? renamed : list)),
        );
      }
      readMyLists(queryClient, userId);
    },
  });
}

export function useDeleteList() {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: queryKeys.lists(userId, userId),
    mutationFn: (listId: string) => deleteList(listId),
    onSettled: (_data, error, listId) => {
      if (!error) {
        showLists(queryClient, userId, (lists) => lists.filter((list) => list.id !== listId));
      }
      readMyLists(queryClient, userId);
    },
  });
}

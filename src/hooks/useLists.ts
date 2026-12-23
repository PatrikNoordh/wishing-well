import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';

import { useAuth } from '@/contexts/AuthContext';
import { createList, deleteList, fetchList, fetchLists, renameList } from '@/lib/api/lists';
import { fetchListShares } from '@/lib/api/listShares';
import type { List } from '@/lib/api/types';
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

/** Who a list is shared with by name. Empty for a list that is not the caller's. */
export function useListShares(listId: string) {
  const { userId } = useAuth();
  return useQuery({
    queryKey: queryKeys.listShares(userId, listId),
    queryFn: () => fetchListShares(listId),
  });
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
    mutationFn: (title: string) => createList(title),
    onSettled: (made) => {
      if (made) showLists(queryClient, userId, (lists) => [...lists, made]);
      readMyLists(queryClient, userId);
    },
  });
}

export function useRenameList() {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: queryKeys.lists(userId, userId),
    mutationFn: ({ listId, title }: { listId: string; title: string }) => renameList(listId, title),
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

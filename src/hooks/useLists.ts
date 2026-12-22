import { useQuery } from '@tanstack/react-query';

import { useAuth } from '@/contexts/AuthContext';
import { fetchList, fetchLists } from '@/lib/api/lists';
import { fetchListShares } from '@/lib/api/listShares';
import { queryKeys } from '@/lib/queryKeys';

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

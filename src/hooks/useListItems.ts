import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/contexts/AuthContext';
import { addListItem, fetchListItems } from '@/lib/api/listItems';
import { queryKeys } from '@/lib/queryKeys';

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
    // Also after a failure: the write may have gone through though its answer was lost. The read
    // is not waited for.
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.listItems(userId, userId) });
    },
  });
}

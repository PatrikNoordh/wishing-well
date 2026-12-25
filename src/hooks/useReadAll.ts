import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { useAuth } from '@/contexts/AuthContext';
import { queryKeys } from '@/lib/queryKeys';

/**
 * Reads again all that the screens that are mounted show. What is on screen stays until the
 * answer is here, and stays if there is none. With `cancelRefetch` a read already on its way is
 * made anew.
 */
export function useReadAll() {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  return useCallback(
    ({ cancelRefetch }: { cancelRefetch: boolean }) =>
      queryClient.refetchQueries(
        { queryKey: queryKeys.all(userId), type: 'active' },
        { cancelRefetch },
      ),
    [queryClient, userId],
  );
}

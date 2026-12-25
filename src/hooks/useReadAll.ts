import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { useAuth } from '@/contexts/AuthContext';
import { queryKeys } from '@/lib/queryKeys';
import { readAnew } from '@/lib/readAnew';

/** Reads anew all that the screens that are mounted show. */
export function useReadAll() {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  return useCallback(
    () => readAnew(queryClient, { queryKey: queryKeys.all(userId), type: 'active' }),
    [queryClient, userId],
  );
}

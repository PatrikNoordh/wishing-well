import { useMutation, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/contexts/AuthContext';
import { openListLink } from '@/lib/api/openListLink';
import { queryKeys } from '@/lib/queryKeys';
import { readAgain } from '@/lib/readAgain';

export function useOpenListLink() {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (code: string) => openListLink(code),
    // The list, its wishes and its owner become visible.
    onSettled: () => readAgain(queryClient, queryKeys.all(userId)),
  });
}

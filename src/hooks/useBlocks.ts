import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/contexts/AuthContext';
import { blockPerson, fetchBlocks, unblockPerson } from '@/lib/api/blocks';
import { queryKeys } from '@/lib/queryKeys';
import { readAgain } from '@/lib/readAgain';

export function useBlocks() {
  const { userId } = useAuth();
  return useQuery({ queryKey: queryKeys.blocks(userId), queryFn: fetchBlocks });
}

export function useBlockPerson() {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (personId: string) => blockPerson(personId),
    // A block reaches everything the two had between them.
    onSettled: () => readAgain(queryClient, queryKeys.all(userId)),
  });
}

export function useUnblockPerson() {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (personId: string) => unblockPerson(personId),
    onSettled: () => readAgain(queryClient, queryKeys.all(userId)),
  });
}

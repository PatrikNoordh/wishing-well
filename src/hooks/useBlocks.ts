import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/contexts/AuthContext';
import { blockPerson, fetchBlockedPeople, fetchBlocks, unblockPerson } from '@/lib/api/blocks';
import { forgetPerson } from '@/lib/forgetPerson';
import { queryKeys } from '@/lib/queryKeys';
import { readAgain } from '@/lib/readAgain';

export function useBlocks() {
  const { userId } = useAuth();
  return useQuery({ queryKey: queryKeys.blocks(userId), queryFn: fetchBlocks });
}

/** The names of those I have blocked. */
export function useBlockedPeople() {
  const { userId } = useAuth();
  return useQuery({ queryKey: queryKeys.blockedPeople(userId), queryFn: fetchBlockedPeople });
}

export function useBlockPerson() {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (personId: string) => blockPerson(personId),
    onSuccess: (_data, personId) => forgetPerson(queryClient, userId, personId),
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

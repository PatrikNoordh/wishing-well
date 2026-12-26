import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';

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

// Who I have blocked has changed: the names held are thrown away, so neither a name nor
// "nobody" is said from before while they are read again.
const resetBlockedPeople = (queryClient: QueryClient, userId: string) =>
  void queryClient.resetQueries({ queryKey: queryKeys.blockedPeople(userId) });

export function useBlockPerson() {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (personId: string) => blockPerson(personId),
    onSuccess: (_data, personId) => {
      forgetPerson(queryClient, userId, personId);
      resetBlockedPeople(queryClient, userId);
    },
    // A block reaches everything the two had between them.
    onSettled: () => readAgain(queryClient, queryKeys.all(userId)),
  });
}

export function useUnblockPerson() {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (personId: string) => unblockPerson(personId),
    onSuccess: () => resetBlockedPeople(queryClient, userId),
    onSettled: () => readAgain(queryClient, queryKeys.all(userId)),
  });
}

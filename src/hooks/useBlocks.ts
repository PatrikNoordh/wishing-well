import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/contexts/AuthContext';
import { blockPerson, fetchBlockedPeople, fetchBlocks, unblockPerson } from '@/lib/api/blocks';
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
    // What is held about them is thrown away, so it is not shown while it is read again.
    onSuccess: async (_data, personId) => {
      const about = [
        queryKeys.profile(userId, personId),
        queryKeys.lists(userId, personId),
        queryKeys.wishes(userId, personId),
        queryKeys.listItems(userId, personId),
        queryKeys.reservations(userId, personId),
      ];
      // First, or a read on its way could put the old answer back.
      await Promise.all(about.map((queryKey) => queryClient.cancelQueries({ queryKey })));
      about.forEach((queryKey) => void queryClient.resetQueries({ queryKey }));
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
    onSettled: () => readAgain(queryClient, queryKeys.all(userId)),
  });
}

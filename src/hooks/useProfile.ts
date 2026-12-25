import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/contexts/AuthContext';
import { fetchProfile, updateProfile, type ProfileChanges } from '@/lib/api/profiles';
import type { Profile } from '@/lib/api/types';
import { queryKeys } from '@/lib/queryKeys';
import { readAgain } from '@/lib/readAgain';

export function useProfile(personId: string) {
  const { userId } = useAuth();
  return useQuery({
    queryKey: queryKeys.profile(userId, personId),
    queryFn: () => fetchProfile(personId),
  });
}

export function useUpdateProfile() {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    // Without network the press fails and says so, rather than being sent long afterwards.
    networkMode: 'always',
    mutationFn: (changes: ProfileChanges) => updateProfile(changes),
    // Also after a failure: the write may have gone through though its answer was lost.
    onSettled: (written) => {
      const key = queryKeys.profile(userId, userId);
      // At once, so no screen shows the old name meanwhile. Nothing after a log out.
      if (written) {
        queryClient.setQueryData<Profile | null>(key, (old) => (old ? written : undefined));
      }
      readAgain(queryClient, key);
    },
  });
}

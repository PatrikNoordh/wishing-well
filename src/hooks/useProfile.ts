import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/contexts/AuthContext';
import { ApiError } from '@/lib/api/errors';
import { fetchProfile, updateProfile, type ProfileChanges } from '@/lib/api/profiles';
import { watchSession } from '@/lib/api/session';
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

// The changes, or how to work them out from what the profile holds right now.
type ProfileUpdate = ProfileChanges | ((current: Profile) => ProfileChanges);

export function useUpdateProfile() {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    // Without network the press fails and says so, rather than being sent long afterwards.
    networkMode: 'always',
    mutationFn: async (update: ProfileUpdate) => {
      if (typeof update !== 'function') return updateProfile(update);
      const stillSignedIn = watchSession();
      const current = await fetchProfile(userId);
      // Not as whoever has signed in while that was read.
      if (!stillSignedIn()) throw new ApiError('not_signed_in');
      if (!current) throw new ApiError('not_allowed');
      const changes = update(current);
      return Object.keys(changes).length > 0 ? updateProfile(changes) : current;
    },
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

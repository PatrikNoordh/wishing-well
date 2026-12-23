import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/contexts/AuthContext';
import { fetchProfile, updateProfile, type ProfileChanges } from '@/lib/api/profiles';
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
    mutationFn: (changes: ProfileChanges) => updateProfile(changes),
    onSettled: () => readAgain(queryClient, queryKeys.profile(userId, userId)),
  });
}

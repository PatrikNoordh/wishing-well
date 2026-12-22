import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/contexts/AuthContext';
import { acceptInvite } from '@/lib/api/acceptInvite';
import { createInvite, fetchInvites, revokeInvite } from '@/lib/api/invites';
import { previewInvite } from '@/lib/api/previewInvite';
import { queryKeys } from '@/lib/queryKeys';

export function useInvites() {
  const { userId } = useAuth();
  return useQuery({ queryKey: queryKeys.invites(userId), queryFn: fetchInvites });
}

export function useCreateInvite() {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createInvite,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.invites(userId) }),
  });
}

export function useRevokeInvite() {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (inviteId: string) => revokeInvite(inviteId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.invites(userId) }),
  });
}

export function useInvitePreview(code: string) {
  const { userId } = useAuth();
  return useQuery({
    queryKey: queryKeys.invitePreview(userId, code),
    queryFn: () => previewInvite(code),
  });
}

export function useAcceptInvite() {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (code: string) => acceptInvite(code),
    // A new contact opens profiles and shared lists. After a refusal the preview is stale.
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.all(userId) }),
  });
}

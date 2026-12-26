import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { useAuth } from '@/contexts/AuthContext';
import { acceptInvite } from '@/lib/api/acceptInvite';
import { createInvite, fetchInvites, revokeInvite } from '@/lib/api/invites';
import { previewInvite } from '@/lib/api/previewInvite';
import { queryKeys } from '@/lib/queryKeys';
import { readAgain } from '@/lib/readAgain';
import { readAnew } from '@/lib/readAnew';

export function useInvites() {
  const { userId } = useAuth();
  return useQuery({ queryKey: queryKeys.invites(userId), queryFn: fetchInvites });
}

/**
 * My invites, by a read that was asked for after the screen opened: one already on its way then
 * may be from before the invite it shows was made, so it is made anew.
 */
export function useInvitesReadFromNow() {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  // Looked at before this screen's own read begins.
  const [joined] = useState(
    () => queryClient.isFetching({ queryKey: queryKeys.invites(userId) }) > 0,
  );
  const invites = useInvites();
  useEffect(() => {
    if (joined) void readAnew(queryClient, { queryKey: queryKeys.invites(userId) });
  }, [joined, queryClient, userId]);
  return invites;
}

export function useCreateInvite() {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createInvite,
    onSettled: () => readAgain(queryClient, queryKeys.invites(userId)),
  });
}

export function useRevokeInvite() {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (inviteId: string) => revokeInvite(inviteId),
    // An invite that was accepted meanwhile has made a contact, who is then shown.
    onSettled: () => readAgain(queryClient, queryKeys.invites(userId), queryKeys.contacts(userId)),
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
    onSettled: () => readAgain(queryClient, queryKeys.all(userId)),
  });
}

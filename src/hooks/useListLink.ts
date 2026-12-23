import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/contexts/AuthContext';
import { ApiError, SharingChangedError } from '@/lib/api/errors';
import { fetchListLink } from '@/lib/api/listLinks';
import { fetchListOpeners } from '@/lib/api/listOpeners';
import { regenerateListLink } from '@/lib/api/regenerateListLink';
import { watchSession } from '@/lib/api/session';
import type { List, ListLink } from '@/lib/api/types';
import { queryKeys } from '@/lib/queryKeys';
import { readAgain } from '@/lib/readAgain';

/** The link of one of my lists, null while it has none. */
export function useListLink(listId: string) {
  const { userId } = useAuth();
  return useQuery({
    queryKey: queryKeys.listLink(userId, listId),
    queryFn: () => fetchListLink(listId),
  });
}

/** Who has opened the link of one of my lists, by name. */
export function useListOpeners(listId: string) {
  const { userId } = useAuth();
  return useQuery({
    queryKey: queryKeys.listOpeners(userId, listId),
    queryFn: () => fetchListOpeners(listId),
  });
}

/**
 * Reads the link at the moment it is to be handed out: the one on screen may have ended. A read
 * answered late can be older than what the sheet has read meanwhile, so it fails with
 * SharingChangedError when a read that landed while it was on its way says otherwise.
 */
export function useCurrentListLink() {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    // Without network it fails at once, and never hands the link out later on its own.
    networkMode: 'always',
    mutationFn: async (listId: string) => {
      const linkState = () =>
        queryClient.getQueryState<ListLink | null>(queryKeys.listLink(userId, listId));
      const listsState = () => queryClient.getQueryState<List[]>(queryKeys.lists(userId, userId));
      const linkReads = linkState()?.dataUpdateCount;
      const listsReads = listsState()?.dataUpdateCount;

      const link = await fetchListLink(listId);

      const linkNow = linkState();
      const listsNow = listsState();
      const replaced = linkNow?.dataUpdateCount !== linkReads && linkNow?.data?.code !== link?.code;
      const ended =
        listsNow?.dataUpdateCount !== listsReads &&
        listsNow?.data?.find((list) => list.id === listId)?.share !== 'link';
      if (replaced || ended) throw new SharingChangedError();
      return link;
    },
    // What is on screen is behind when it differs.
    onSettled: (_link, _error, listId) =>
      readAgain(
        queryClient,
        queryKeys.listLink(userId, listId),
        queryKeys.listOpeners(userId, listId),
        queryKeys.lists(userId, userId),
      ),
  });
}

/** "New link" failed before anything was asked for, so there is certainly no new one. */
export class NothingSentError extends Error {
  constructor(readonly reason: unknown) {
    super('nothing sent');
  }
}

/** "New link": the one the sheet showed stops working, and no other one. */
export function useRegenerateListLink() {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    // Lets useMyAudiences see that a write is on its way.
    mutationKey: queryKeys.lists(userId, userId),
    // Without network it fails at once and says so, and no link is replaced later on its own.
    networkMode: 'always',
    mutationFn: async ({ listId, seen }: { listId: string; seen: string }) => {
      const stillSignedIn = watchSession();
      // A link made on another phone meanwhile may have been sent to people already.
      const now = await fetchListLink(listId).catch((error) => {
        throw new NothingSentError(error);
      });
      if (now?.code !== seen) throw new SharingChangedError();
      if (!stillSignedIn()) throw new ApiError('not_signed_in');
      await regenerateListLink(listId);
    },
    // Also after a failure: the new link may have been made though its answer was lost.
    onSettled: (_data, _error, { listId }) =>
      readAgain(
        queryClient,
        queryKeys.listLink(userId, listId),
        queryKeys.listOpeners(userId, listId),
        queryKeys.linkAccess(userId),
        queryKeys.lists(userId, userId),
      ),
  });
}

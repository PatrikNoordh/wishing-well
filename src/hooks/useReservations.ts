import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/contexts/AuthContext';
import { ApiError, isUnanswered } from '@/lib/api/errors';
import {
  fetchMyReservations,
  fetchReservations,
  reserveWish,
  unreserveWish,
} from '@/lib/api/reservations';
import { watchSession } from '@/lib/api/session';
import type { Wish } from '@/lib/api/types';
import { boughtReservation, forgetBought } from '@/lib/bought';
import { queryKeys } from '@/lib/queryKeys';
import { readAndWait } from '@/lib/readAgain';

/** The reservations on a person's wishes. Never any for the caller's own. */
export function useReservations(ownerId: string) {
  const { userId } = useAuth();
  return useQuery({
    queryKey: queryKeys.reservations(userId, ownerId),
    queryFn: () => fetchReservations(ownerId),
  });
}

export function useMyReservations() {
  const { userId } = useAuth();
  return useQuery({ queryKey: queryKeys.myReservations(userId), queryFn: fetchMyReservations });
}

/** Whether a reservation or an undo is on its way, from whichever screen. */
export function useIsReserving() {
  const { userId } = useAuth();
  return useIsMutating({ mutationKey: queryKeys.allReservations(userId) }) > 0;
}

type Target = Pick<Wish, 'id' | 'owner_id'>;

// Whether what was asked for is so, though the answer was not yes: the reservation was mine
// already, or the write was done and its answer lost. If it cannot be read, that failure is the
// answer, so "Someone got there first" is never said of a reservation that may be my own.
async function writeAndCheck(
  write: (wishId: string) => Promise<void>,
  { id, owner_id }: Target,
  userId: string,
  held: boolean,
) {
  const stillSignedIn = watchSession();
  try {
    await write(id);
  } catch (failure) {
    const mayBeSo =
      isUnanswered(failure) || (failure instanceof ApiError && failure.code === 'already_reserved');
    // Not as whoever has signed in meanwhile.
    if (!mayBeSo || !stillSignedIn()) throw failure;
    const rows = await fetchReservations(owner_id);
    if (rows.some((row) => row.wish_id === id && row.reserved_by === userId) !== held) {
      throw failure;
    }
  }
}

// Unlike other writes, this one is not done before the reservations are read again: a second
// press on what is still shown as free would write once more.
function useReservationMutation(write: (wishId: string) => Promise<void>, held: boolean) {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: queryKeys.allReservations(userId),
    mutationFn: (wish: Target) => writeAndCheck(write, wish, userId, held),
    // "Bought" goes with the reservation it was said of, also when the screen is left. It is
    // noted before "Undo" is sent: the answer may come after the wish is marked anew.
    onMutate: (wish) => (held ? undefined : boughtReservation(userId, wish.id)),
    onSuccess: (_data, wish, marked) => {
      if (marked !== undefined) forgetBought(userId, wish.id, marked);
    },
    onSettled: (_data, error) =>
      // A refusal means what is on screen is old: taken first, or no longer shared.
      readAndWait(
        queryClient,
        ...(error
          ? [queryKeys.all(userId)]
          : [queryKeys.allReservations(userId), queryKeys.myReservations(userId)]),
      ),
  });
}

export const useReserveWish = () => useReservationMutation(reserveWish, true);
export const useUnreserveWish = () => useReservationMutation(unreserveWish, false);

import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/contexts/AuthContext';
import {
  fetchMyReservations,
  fetchReservations,
  reserveWish,
  unreserveWish,
} from '@/lib/api/reservations';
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

// Unlike other writes, this one is not done before the reservations are read again: a second
// press on what is still shown as free would tell the holder that someone got there first.
function useReservationMutation(mutationFn: (wishId: string) => Promise<void>) {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: queryKeys.allReservations(userId),
    mutationFn,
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

export const useReserveWish = () => useReservationMutation(reserveWish);
export const useUnreserveWish = () => useReservationMutation(unreserveWish);

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/contexts/AuthContext';
import {
  fetchMyReservations,
  fetchReservations,
  reserveWish,
  unreserveWish,
} from '@/lib/api/reservations';
import { queryKeys } from '@/lib/queryKeys';
import { readAgain } from '@/lib/readAgain';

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

function useReservationMutation(mutationFn: (wishId: string) => Promise<void>) {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSettled: (_data, error) =>
      // A refusal means what is on screen is old: taken first, or no longer shared.
      readAgain(
        queryClient,
        ...(error
          ? [queryKeys.all(userId)]
          : [queryKeys.allReservations(userId), queryKeys.myReservations(userId)]),
      ),
  });
}

export const useReserveWish = () => useReservationMutation(reserveWish);
export const useUnreserveWish = () => useReservationMutation(unreserveWish);

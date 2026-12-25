import type { ReserveControlProps } from '@/components/ui/ReserveControl';
import { useAuth } from '@/contexts/AuthContext';
import {
  useIsReserving,
  useReservations,
  useReserveWish,
  useUnreserveWish,
} from '@/hooks/useReservations';
import type { Wish } from '@/lib/api/types';

/** What to offer under someone else's wishes, and the read of what is taken. */
export function useReserveControls(ownerId: string, onRefused: (refusal: Error) => void) {
  const { userId } = useAuth();
  const reservations = useReservations(ownerId);
  const reserving = useIsReserving();
  const reserve = useReserveWish();
  const unreserve = useUnreserveWish();
  // Off while a reservation is on its way, and until what is taken has been read after it.
  const disabled = reserving || !reservations.isSuccess || reservations.isFetching;

  const controlFor = (wish: Wish): Omit<ReserveControlProps, 'wishTitle'> | undefined => {
    // Nothing about reservations on a wish of my own, whatever led here.
    if (!reservations.data || wish.owner_id === userId) return undefined;
    const row = reservations.data.find((taken) => taken.wish_id === wish.id);
    return {
      state: !row ? 'free' : row.reserved_by === userId ? 'mine' : 'taken',
      disabled,
      onReserve: () => reserve.mutate(wish.id, { onError: onRefused }),
      onUndo: () => unreserve.mutate(wish.id, { onError: onRefused }),
    };
  };

  return { reservations, controlFor };
}

import type { ReserveControlProps } from '@/components/ui/ReserveControl';
import { useAuth } from '@/contexts/AuthContext';
import {
  useIsReserving,
  useReservations,
  useReserveWish,
  useUnreserveWish,
} from '@/hooks/useReservations';
import type { Wish } from '@/lib/api/types';

/**
 * Reserving and undoing, and telling a refusal. Call it where it stays on screen until the answer
 * is in: what is called back is dropped with the part that pressed. It reads nothing.
 */
export function useReserveActions(onRefused: (refusal: Error) => void) {
  const reserve = useReserveWish();
  const unreserve = useUnreserveWish();
  return {
    reserve: (wishId: string) => reserve.mutate(wishId, { onError: onRefused }),
    undo: (wishId: string) => unreserve.mutate(wishId, { onError: onRefused }),
  };
}

/** What to offer under someone else's wishes, and the read of what is taken. */
export function useReserveControls(ownerId: string, actions: ReturnType<typeof useReserveActions>) {
  const { userId } = useAuth();
  const reservations = useReservations(ownerId);
  const reserving = useIsReserving();
  // Off while a reservation is on its way, and until what is taken has been read after it.
  const disabled = reserving || !reservations.isSuccess || reservations.isFetching;

  const controlFor = (wish: Wish): Omit<ReserveControlProps, 'wishTitle'> | undefined => {
    // Nothing about reservations on a wish of my own, whatever led here.
    if (!reservations.data || wish.owner_id === userId) return undefined;
    const row = reservations.data.find((taken) => taken.wish_id === wish.id);
    return {
      state: !row ? 'free' : row.reserved_by === userId ? 'mine' : 'taken',
      disabled,
      onReserve: () => actions.reserve(wish.id),
      onUndo: () => actions.undo(wish.id),
    };
  };

  return { reservations, controlFor };
}

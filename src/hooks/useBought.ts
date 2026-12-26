import { useSyncExternalStore } from 'react';

import { useAuth } from '@/contexts/AuthContext';
import type { Reservation } from '@/lib/api/types';
import { forgetBought, parseBought, readBought, saveBought, subscribeToBought } from '@/lib/bought';

/** The signed-in person's "Bought" marks. */
export function useBought() {
  const { userId } = useAuth();
  const stored = useSyncExternalStore(subscribeToBought, () => readBought(userId));
  const marks = parseBought(stored);

  return {
    // False when what is stored cannot be read: then nothing is known, marked or not.
    readable: marks !== undefined,
    isBought: ({ wish_id, created_at }: Reservation) =>
      marks?.some((mark) => mark.wish === wish_id && mark.reserved === created_at) ?? false,
    /** False when it could not be saved. `onList` are the reservations now shown. */
    setBought: (reservation: Reservation, bought: boolean, onList: Reservation[]) =>
      bought
        ? saveBought(userId, reservation, onList)
        : forgetBought(userId, reservation.wish_id, reservation.created_at),
  };
}

import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo } from 'react-native';

import type { ReserveControlProps } from '@/components/ui/ReserveControl';
import { useAuth } from '@/contexts/AuthContext';
import { useNotice } from '@/contexts/NoticeContext';
import { useContacts } from '@/hooks/useContacts';
import { useIsInFront } from '@/hooks/useIsInFront';
import {
  useIsReserving,
  useReservations,
  useReserveWish,
  useUnreserveWish,
} from '@/hooks/useReservations';
import { errorKey, isUnanswered } from '@/lib/api/errors';
import type { Wish } from '@/lib/api/types';

type FailedKey = 'reserve.notReserved' | 'reserve.notConfirmed' | 'reserve.undoNotConfirmed';

/**
 * Reserving and undoing, and telling what came of it: a refusal or failure here while the screen
 * is in front, and otherwise wherever the person is. Call it where it stays on screen until the
 * answer is in. It reads nothing.
 */
export function useReserveActions(onFailed: (message: string) => void) {
  const { t } = useTranslation();
  const tell = useNotice();
  const isInFront = useIsInFront();
  const reserve = useReserveWish();
  const unreserve = useUnreserveWish();
  // The wishes being written from here: a second press can land before the first is drawn.
  const sending = useRef(new Set<string>());

  const run = async (
    write: ReturnType<typeof useReserveWish>,
    wish: Wish,
    done: 'reserve.nowMine' | 'reserve.undone',
    notDone: (failure: unknown) => FailedKey,
  ) => {
    if (sending.current.has(wish.id)) return;
    sending.current.add(wish.id);
    try {
      // Not mutate(): its callbacks are dropped with the screen.
      await write.mutateAsync(wish);
      // Once, by name: the badge and the button have changed under the finger.
      if (isInFront()) AccessibilityInfo.announceForAccessibility(t(done, { title: wish.title }));
    } catch (failure) {
      const reason = t(errorKey(failure));
      if (isInFront()) onFailed(reason);
      // Elsewhere it has to say which wish. After a log out this has nowhere to go.
      else tell(`${t(notDone(failure), { title: wish.title })} ${reason}`);
    } finally {
      sending.current.delete(wish.id);
    }
  };

  return {
    reserve: (wish: Wish) =>
      void run(reserve, wish, 'reserve.nowMine', (failure) =>
        isUnanswered(failure) ? 'reserve.notConfirmed' : 'reserve.notReserved',
      ),
    undo: (wish: Wish) =>
      void run(unreserve, wish, 'reserve.undone', () => 'reserve.undoNotConfirmed'),
  };
}

/** What to offer under someone else's wishes, and the reads of what is taken and by whom. */
export function useReserveControls(ownerId: string, actions: ReturnType<typeof useReserveActions>) {
  const { userId } = useAuth();
  const reservations = useReservations(ownerId);
  // The only names "Reserved" may carry: those of my own contacts.
  const contacts = useContacts();
  const reserving = useIsReserving();
  // Off while a reservation is on its way, and until what is taken has been read after it.
  const disabled = reserving || !reservations.isSuccess || reservations.isFetching;

  const controlFor = (wish: Wish): Omit<ReserveControlProps, 'wishTitle'> | undefined => {
    // Nothing about reservations on a wish of my own, whatever led here.
    if (!reservations.data || wish.owner_id === userId) return undefined;
    const row = reservations.data.find((taken) => taken.wish_id === wish.id);
    // Kept names are not proof of a contact once reading them again has failed.
    const holder = contacts.error
      ? undefined
      : contacts.data?.find((contact) => contact.person.id === row?.reserved_by);
    return {
      state: !row ? 'free' : row.reserved_by === userId ? 'mine' : 'taken',
      takenBy: holder?.person.display_name,
      disabled,
      onReserve: () => actions.reserve(wish),
      onUndo: () => actions.undo(wish),
    };
  };

  return { reservations, contacts, controlFor };
}

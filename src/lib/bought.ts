// What I have marked "Bought". Kept on this phone only, under the signed-in person's id, and
// sent nowhere. A mark is a wish and the time of its reservation, so that one left over from an
// earlier reservation of the wish counts for nothing. A log out keeps them; deleting the account
// has to remove them (WISH-10). Read and written at once, so nothing lands late.
import Storage from 'expo-sqlite/kv-store';
import { z } from 'zod';

import type { Reservation } from '@/lib/api/types';
import { BOUGHT_MARKS_MAX } from '@/lib/constants';

// Strict: what a later version keeps in a mark is not this one's to drop.
const marksSchema = z.array(z.strictObject({ wish: z.string(), reserved: z.string() }));
export type BoughtMarks = z.infer<typeof marksSchema>;

const key = (userId: string) => `bought:${userId}`;

const listeners = new Set<() => void>();

export function subscribeToBought(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** What is stored, as it is. `undefined` when the phone cannot be read. */
export function readBought(userId: string): string | undefined {
  try {
    return Storage.getItemSync(key(userId)) ?? '';
  } catch {
    return undefined;
  }
}

/** The marks in what is stored. `undefined` when that cannot be read or understood. */
export function parseBought(stored: string | undefined): BoughtMarks | undefined {
  if (stored === '') return [];
  try {
    return marksSchema.parse(JSON.parse(stored ?? ''));
  } catch {
    return undefined;
  }
}

const marksOf = (userId: string) => parseBought(readBought(userId));

function write(userId: string, marks: BoughtMarks): boolean {
  try {
    Storage.setItemSync(key(userId), JSON.stringify(marks));
  } catch {
    return false;
  }
  listeners.forEach((listener) => listener());
  return true;
}

const idOf = ({ wish, reserved }: BoughtMarks[number]) => `${wish} ${reserved}`;

// Over the limit, the oldest of those that are not on the list go first.
function capped(marks: BoughtMarks, onList: Reservation[]) {
  const listed = new Set(
    onList.map((row) => idOf({ wish: row.wish_id, reserved: row.created_at })),
  );
  const excess = Math.max(marks.length - BOUGHT_MARKS_MAX, 0);
  const gone = new Set(marks.filter((mark) => !listed.has(idOf(mark))).slice(0, excess));
  return marks.filter((mark) => !gone.has(mark)).slice(-BOUGHT_MARKS_MAX);
}

/**
 * Marks a reservation, one of those `onList`. False when it could not be saved, and nothing has
 * changed: nothing is written over what cannot be read.
 */
export function saveBought(userId: string, reservation: Reservation, onList: Reservation[]) {
  const marks = marksOf(userId);
  if (!marks) return false;
  const others = marks.filter((mark) => mark.wish !== reservation.wish_id);
  const mark = { wish: reservation.wish_id, reserved: reservation.created_at };
  return write(userId, capped([...others, mark], onList));
}

/** When the reservation a wish is marked for was made. `undefined` when it is not marked. */
export const boughtReservation = (userId: string, wishId: string) =>
  marksOf(userId)?.find((mark) => mark.wish === wishId)?.reserved;

/** Takes away the mark of one reservation of a wish, and no newer one. False as above. */
export function forgetBought(userId: string, wishId: string, reserved: string) {
  const marks = marksOf(userId);
  if (!marks) return false;
  const next = marks.filter((mark) => mark.wish !== wishId || mark.reserved !== reserved);
  return next.length === marks.length || write(userId, next);
}

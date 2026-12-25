// What I have marked "Bought". Kept on this phone only, under the signed-in person's id, and
// sent nowhere. A mark is a wish and the time of its reservation, so that one left over from an
// earlier reservation of the wish counts for nothing. A log out keeps them; deleting the account
// has to remove them (WISH-10). Read and written at once, so nothing lands late.
import Storage from 'expo-sqlite/kv-store';
import { z } from 'zod';

import type { Reservation } from '@/lib/api/types';
import { BOUGHT_MARKS_MAX } from '@/lib/constants';

const marksSchema = z.array(z.object({ wish: z.string(), reserved: z.string() }));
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

// What cannot be understood holds no mark that could be kept.
export function parseBought(stored: string): BoughtMarks {
  try {
    return marksSchema.parse(JSON.parse(stored));
  } catch {
    return [];
  }
}

function write(userId: string, wishId: string, reservedAt?: string): boolean {
  const stored = readBought(userId);
  // Writing over what cannot be read would lose it.
  if (stored === undefined) return false;
  const marks = parseBought(stored);
  const next = marks.filter((mark) => mark.wish !== wishId);
  if (reservedAt !== undefined) next.push({ wish: wishId, reserved: reservedAt });
  else if (next.length === marks.length) return true;
  try {
    Storage.setItemSync(key(userId), JSON.stringify(next.slice(-BOUGHT_MARKS_MAX)));
  } catch {
    return false;
  }
  listeners.forEach((listener) => listener());
  return true;
}

/** False when it could not be saved, and nothing has changed. */
export const saveBought = (userId: string, { wish_id, created_at }: Reservation) =>
  write(userId, wish_id, created_at);

export const forgetBought = (userId: string, wishId: string) => write(userId, wishId);

// The owner of a wish never gets a reservation on it from here: not a row, not a count, and
// the same refusal to reserve whether it is taken or not.
import { ApiError } from './errors';
import { now } from './mock/db';
import { canSeeProfile, canViewWish, ownsWish } from './mock/rules';
import { request } from './mock/server';
import { remove } from './mock/triggers';
import type { Profile, Reservation, Wish } from './types';

export type MyReservation = Reservation & { wish: Wish; owner: Profile | null };

/** The reservations on a person's wishes. Always empty for the caller's own. */
export function fetchReservations(ownerId: string): Promise<Reservation[]> {
  return request((db, me) =>
    db.reservations.filter(
      (row) =>
        db.wishes.some((w) => w.id === row.wish_id && w.owner_id === ownerId) &&
        (row.reserved_by === me ||
          (canViewWish(db, me, row.wish_id) && !ownsWish(db, me, row.wish_id))),
    ),
  );
}

/** What the caller is buying. A wish no longer shared with them is left out. */
export function fetchMyReservations(): Promise<MyReservation[]> {
  return request((db, me) =>
    db.reservations
      .filter((row) => row.reserved_by === me)
      .flatMap((row) => {
        const wish = db.wishes.find((w) => w.id === row.wish_id && canViewWish(db, me, w.id));
        if (!wish) return [];
        const owner = db.profiles.find(
          (p) => p.id === wish.owner_id && canSeeProfile(db, me, p.id),
        );
        return [{ ...row, wish, owner: owner ?? null }];
      }),
  );
}

export function reserveWish(wishId: string): Promise<void> {
  return request((db, me) => {
    // The policy refuses before the unique key is checked, so nothing can be probed.
    if (!canViewWish(db, me, wishId) || ownsWish(db, me, wishId)) {
      throw new ApiError('not_allowed');
    }
    if (db.reservations.some((row) => row.wish_id === wishId)) {
      throw new ApiError('already_reserved');
    }
    db.reservations.push({ wish_id: wishId, reserved_by: me, created_at: now() });
  });
}

export function unreserveWish(wishId: string): Promise<void> {
  return request((db, me) => {
    remove(db.reservations, (row) => row.wish_id === wishId && row.reserved_by === me);
  });
}

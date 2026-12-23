import { ApiError } from './errors';
import { isConnected, ownsWish } from './mock/rules';
import { request } from './mock/server';
import { remove } from './mock/triggers';
import type { WishAudience } from './types';

/** The chosen people of a wish. Only its owner gets any. */
export function fetchWishAudience(wishId: string): Promise<WishAudience[]> {
  return request((db, me) =>
    db.wish_audience.filter((row) => row.wish_id === wishId && ownsWish(db, me, wishId)),
  );
}

/** The chosen people of all the caller's wishes, in one request. */
export function fetchMyWishAudiences(): Promise<WishAudience[]> {
  return request((db, me) => db.wish_audience.filter((row) => ownsWish(db, me, row.wish_id)));
}

export function addWishAudience({ wish_id, person_id }: WishAudience): Promise<void> {
  return request((db, me) => {
    if (!ownsWish(db, me, wish_id) || !isConnected(db, me, person_id)) {
      throw new ApiError('not_allowed');
    }
    if (db.wish_audience.some((r) => r.wish_id === wish_id && r.person_id === person_id)) {
      throw new ApiError('unknown');
    }
    db.wish_audience.push({ wish_id, person_id });
  });
}

export function removeWishAudience({ wish_id, person_id }: WishAudience): Promise<void> {
  return request((db, me) => {
    if (!ownsWish(db, me, wish_id)) return;
    remove(db.wish_audience, (r) => r.wish_id === wish_id && r.person_id === person_id);
  });
}

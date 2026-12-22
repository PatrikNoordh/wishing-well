import { z } from 'zod';

import {
  STORE_NAME_MAX_LENGTH,
  WISH_NOTE_MAX_LENGTH,
  WISH_TITLE_MAX_LENGTH,
  WISH_URL_MAX_LENGTH,
} from '@/lib/constants';

import { ApiError } from './errors';
import { parseInput, text } from './input';
import { newId, now } from './mock/db';
import { canViewWish } from './mock/rules';
import { request } from './mock/server';
import type { Wish } from './types';

// The limits of the storage path and of numeric(12, 2).
const IMAGE_PATH_MAX_LENGTH = 300;
const PRICE_LIMIT = 1e10;

// The columns a client may write. Anything else, `owner_id` above all, is dropped.
const wishFields = z.object({
  // btrim() trims spaces only.
  title: text(Number.MAX_SAFE_INTEGER).refine((value) => {
    const length = [...value.replace(/^ +| +$/g, '')].length;
    return length >= 1 && length <= WISH_TITLE_MAX_LENGTH;
  }),
  note: text(WISH_NOTE_MAX_LENGTH).nullable(),
  url: text(WISH_URL_MAX_LENGTH)
    .regex(/^https?:\/\//)
    .nullable(),
  price: z
    .number()
    .min(0)
    .lt(PRICE_LIMIT)
    .transform((value) => Math.round(value * 100) / 100)
    .nullable(),
  currency: z
    .string()
    .regex(/^[A-Z]{3}$/)
    .nullable(),
  store_name: text(STORE_NAME_MAX_LENGTH).nullable(),
  image_path: text(IMAGE_PATH_MAX_LENGTH).nullable(),
  audience: z.enum(['lists', 'people', 'only_me']),
});
const newWish = wishFields.partial().required({ title: true });
const wishChanges = wishFields.partial();

export type NewWish = z.input<typeof newWish>;
export type WishChanges = z.input<typeof wishChanges>;

/** wishes_guard: a photo must be in its owner's folder. */
function assertOwnPhoto(path: string | null | undefined, ownerId: string) {
  if (path != null && path.split('/')[0] !== ownerId) {
    throw new ApiError('image_path_not_owned');
  }
}

/** A person's wishes that the caller may see, newest first. */
export function fetchWishes(ownerId: string): Promise<Wish[]> {
  return request((db, me) =>
    db.wishes
      .filter((wish) => wish.owner_id === ownerId && canViewWish(db, me, wish.id))
      .reverse()
      .sort((a, b) => b.created_at.localeCompare(a.created_at)),
  );
}

/** null when the wish is gone or not shared with the caller: the two look the same. */
export function fetchWish(wishId: string): Promise<Wish | null> {
  return request(
    (db, me) => db.wishes.find((w) => w.id === wishId && canViewWish(db, me, w.id)) ?? null,
  );
}

export async function createWish(input: NewWish): Promise<Wish> {
  const fields = parseInput(newWish, input);
  return request((db, me) => {
    assertOwnPhoto(fields.image_path, me);
    const createdAt = now();
    const wish: Wish = {
      note: null,
      url: null,
      price: null,
      currency: null,
      store_name: null,
      image_path: null,
      audience: 'lists',
      ...fields,
      id: newId(),
      owner_id: me,
      created_at: createdAt,
      updated_at: createdAt,
    };
    db.wishes.push(wish);
    return wish;
  });
}

export async function updateWish(wishId: string, changes: WishChanges): Promise<Wish> {
  const fields = parseInput(wishChanges, changes);
  return request((db, me) => {
    const wish = db.wishes.find((w) => w.id === wishId && w.owner_id === me);
    if (!wish) throw new ApiError('not_allowed');
    assertOwnPhoto(fields.image_path, me);
    Object.assign(wish, fields, { updated_at: now() });
    return wish;
  });
}

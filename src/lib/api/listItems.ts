import { ApiError } from './errors';
import { now } from './mock/db';
import { canViewList, canViewWish, ownsList, ownsWish } from './mock/rules';
import { request } from './mock/server';
import { remove } from './mock/triggers';
import type { ListItem } from './types';

/** Which of a person's wishes are in which category, as far as the caller may see both. */
export function fetchListItems(ownerId: string): Promise<ListItem[]> {
  return request((db, me) =>
    db.list_items.filter(
      (item) =>
        db.lists.some((l) => l.id === item.list_id && l.owner_id === ownerId) &&
        (ownsList(db, me, item.list_id) ||
          (canViewList(db, me, item.list_id) && canViewWish(db, me, item.wish_id))),
    ),
  );
}

/** Done also when the wish is already there, so a write whose answer was lost can be sent again. */
export function addListItem({
  list_id,
  wish_id,
}: Pick<ListItem, 'list_id' | 'wish_id'>): Promise<void> {
  return request((db, me) => {
    // list_items_guard runs before the policy.
    const list = db.lists.find((l) => l.id === list_id);
    const wish = db.wishes.find((w) => w.id === wish_id);
    if (list?.is_main) throw new ApiError('main_list_has_no_items');
    if (list?.owner_id !== wish?.owner_id) throw new ApiError('owner_mismatch');
    if (!ownsList(db, me, list_id) || !ownsWish(db, me, wish_id)) {
      throw new ApiError('not_allowed');
    }
    if (db.list_items.some((i) => i.list_id === list_id && i.wish_id === wish_id)) return;
    db.list_items.push({ list_id, wish_id, created_at: now() });
  });
}

/** Done also when it is not there. Another person's list is left alone, as by the policy. */
export function removeListItem({
  list_id,
  wish_id,
}: Pick<ListItem, 'list_id' | 'wish_id'>): Promise<void> {
  return request((db, me) => {
    if (!ownsList(db, me, list_id)) return;
    remove(db.list_items, (row) => row.list_id === list_id && row.wish_id === wish_id);
  });
}

// Who sees what, written once: the helper functions of the migration, ported. Every data
// function asks here, as every policy does there.
import type { Db } from './db';

export const isConnected = (db: Db, me: string, other: string) =>
  db.connections.some(
    (c) => (c.user_a === me && c.user_b === other) || (c.user_a === other && c.user_b === me),
  );

/** Has either of the two blocked the other? */
export const isBlocked = (db: Db, me: string, other: string) =>
  db.blocks.some(
    (b) =>
      (b.blocker_id === me && b.blocked_id === other) ||
      (b.blocker_id === other && b.blocked_id === me),
  );

export const ownsList = (db: Db, me: string, listId: string) =>
  db.lists.some((l) => l.id === listId && l.owner_id === me);

export const ownsWish = (db: Db, me: string, wishId: string) =>
  db.wishes.some((w) => w.id === wishId && w.owner_id === me);

/** can_view_list() */
export function canViewList(db: Db, me: string, listId: string): boolean {
  const list = db.lists.find((l) => l.id === listId);
  if (!list) return false;
  if (list.owner_id === me) return true;
  if (isBlocked(db, me, list.owner_id)) return false;
  switch (list.share) {
    case 'contacts':
      return isConnected(db, me, list.owner_id);
    case 'people':
      return (
        isConnected(db, me, list.owner_id) &&
        db.list_shares.some((s) => s.list_id === listId && s.person_id === me)
      );
    case 'link':
      return db.list_link_access.some((a) => a.list_id === listId && a.user_id === me);
    case 'public':
      return true;
    case 'private':
      return false;
  }
}

/** can_view_wish(): the one place that decides who sees a wish. The wish's own choice wins. */
export function canViewWish(db: Db, me: string, wishId: string): boolean {
  const wish = db.wishes.find((w) => w.id === wishId);
  if (!wish) return false;
  if (wish.owner_id === me) return true;
  if (isBlocked(db, me, wish.owner_id)) return false;
  switch (wish.audience) {
    case 'only_me':
      return false;
    case 'people':
      return (
        isConnected(db, me, wish.owner_id) &&
        db.wish_audience.some((a) => a.wish_id === wishId && a.person_id === me)
      );
    case 'lists':
      return (
        db.lists.some(
          (l) => l.owner_id === wish.owner_id && l.is_main && canViewList(db, me, l.id),
        ) || db.list_items.some((i) => i.wish_id === wishId && canViewList(db, me, i.list_id))
      );
  }
}

/** can_see_profile(): yourself, a contact, or the owner of a list you can see. */
export function canSeeProfile(db: Db, me: string, id: string): boolean {
  if (id === me) return true;
  if (isBlocked(db, me, id)) return false;
  return (
    isConnected(db, me, id) || db.lists.some((l) => l.owner_id === id && canViewList(db, me, l.id))
  );
}

/** can_view_image() */
export const canViewImage = (db: Db, me: string, path: string) =>
  db.wishes.some((w) => w.image_path === path && canViewWish(db, me, w.id));

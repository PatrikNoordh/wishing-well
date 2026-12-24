// What the database does by itself after a change (the triggers in the migration).
import type { List, ListShareMode } from '../types';
import { newCode, now, type Db } from './db';

function remove<T>(rows: T[], matches: (row: T) => boolean) {
  for (let index = rows.length - 1; index >= 0; index -= 1) {
    if (matches(rows[index])) rows.splice(index, 1);
  }
}

/** Is `person` one of the two, and `owner` the other? */
function between(a: string, b: string, person: string, owner: string | undefined) {
  return (person === a && owner === b) || (person === b && owner === a);
}

const wishOwner = (db: Db, wishId: string) => db.wishes.find((w) => w.id === wishId)?.owner_id;
const listOwner = (db: Db, listId: string) => db.lists.find((l) => l.id === listId)?.owner_id;

/** Deletes the contact and everything between the two (connections_cleanup). */
export function endConnection(db: Db, a: string, b: string) {
  const isPair = (c: { user_a: string; user_b: string }) => between(a, b, c.user_a, c.user_b);
  if (!db.connections.some(isPair)) return;
  remove(db.connections, isPair);
  remove(db.reservations, (r) => between(a, b, r.reserved_by, wishOwner(db, r.wish_id)));
  remove(db.wish_audience, (row) => between(a, b, row.person_id, wishOwner(db, row.wish_id)));
  remove(db.list_shares, (row) => between(a, b, row.person_id, listOwner(db, row.list_id)));
  remove(db.list_link_access, (row) => between(a, b, row.user_id, listOwner(db, row.list_id)));
}

/** blocks_cleanup */
export function cleanUpBlock(db: Db, blocker: string, blocked: string) {
  endConnection(db, blocker, blocked);
  // Again, for two who were not contacts.
  remove(db.list_link_access, (row) =>
    between(blocker, blocked, row.user_id, listOwner(db, row.list_id)),
  );
  remove(db.reservations, (r) =>
    between(blocker, blocked, r.reserved_by, wishOwner(db, r.wish_id)),
  );
}

export function dropLinkAccess(db: Db, listId: string) {
  remove(db.list_link_access, (row) => row.list_id === listId);
}

/** lists_link_lifecycle: run after `share` has changed. */
export function syncListLink(db: Db, list: List, before: ListShareMode) {
  if (list.share === 'link' && before !== 'link') {
    db.list_links.push({ list_id: list.id, code: newCode(), created_at: now() });
  } else if (before === 'link' && list.share !== 'link') {
    remove(db.list_links, (row) => row.list_id === list.id);
    dropLinkAccess(db, list.id);
  }
}

export { remove };

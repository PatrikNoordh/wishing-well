import { ownsList } from './mock/rules';
import { request } from './mock/server';
import type { ListLink } from './types';

/** The link code of a list shared by link. Only its owner gets it. */
export function fetchListLink(listId: string): Promise<ListLink | null> {
  return request((db, me) =>
    ownsList(db, me, listId) ? (db.list_links.find((r) => r.list_id === listId) ?? null) : null,
  );
}

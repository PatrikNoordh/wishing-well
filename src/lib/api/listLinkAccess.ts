import { ownsList } from './mock/rules';
import { request } from './mock/server';
import type { ListLinkAccess } from './types';

/** Who has opened a list's link: all of them for the owner, else only the caller's own row. */
export function fetchListLinkAccess(listId: string): Promise<ListLinkAccess[]> {
  return request((db, me) =>
    db.list_link_access.filter(
      (row) => row.list_id === listId && (row.user_id === me || ownsList(db, me, listId)),
    ),
  );
}

/** Who has opened the links of all the caller's lists, in one request. */
export function fetchMyListLinkAccess(): Promise<ListLinkAccess[]> {
  return request((db, me) => db.list_link_access.filter((row) => ownsList(db, me, row.list_id)));
}

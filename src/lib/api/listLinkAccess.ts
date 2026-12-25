import { canSeeProfile, canViewList, ownsList } from './mock/rules';
import { request } from './mock/server';
import type { List, ListLinkAccess, Profile } from './types';

export type OpenedList = { list: List; owner: Profile };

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

/**
 * The lists of others that the caller has opened by link and still sees, by owner. Opening one's
 * own link records nothing, so a row of the caller's is never of their own list.
 */
export function fetchOpenedLists(): Promise<OpenedList[]> {
  return request((db, me) =>
    db.list_link_access
      .filter((row) => row.user_id === me)
      .flatMap((row) => {
        const list = db.lists.find((l) => l.id === row.list_id && canViewList(db, me, l.id));
        const owner = db.profiles.find(
          (p) => p.id === list?.owner_id && canSeeProfile(db, me, p.id),
        );
        return list && owner ? [{ list, owner }] : [];
      })
      .sort(
        (a, b) =>
          a.owner.display_name.localeCompare(b.owner.display_name) ||
          Number(b.list.is_main) - Number(a.list.is_main) ||
          a.list.created_at.localeCompare(b.list.created_at),
      ),
  );
}

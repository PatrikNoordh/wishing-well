import { z } from 'zod';

import { LIST_TITLE_MAX_LENGTH } from '@/lib/constants';

import { ApiError, SharingChangedError } from './errors';
import { parseInput, requiredText } from './input';
import { laterThan, newId, now } from './mock/db';
import { canViewList } from './mock/rules';
import { request } from './mock/server';
import { remove, syncListLink } from './mock/triggers';
import type { List, ListShareMode } from './types';

const share = z.enum(['private', 'contacts', 'people', 'link', 'public']);
const categoryTitle = requiredText(LIST_TITLE_MAX_LENGTH);

/** A person's lists that the caller may see: "All" first, then the categories by age. */
export function fetchLists(ownerId: string): Promise<List[]> {
  return request((db, me) =>
    db.lists
      .filter((list) => list.owner_id === ownerId && canViewList(db, me, list.id))
      .sort(
        (a, b) => Number(b.is_main) - Number(a.is_main) || a.created_at.localeCompare(b.created_at),
      ),
  );
}

export function fetchList(listId: string): Promise<List | null> {
  return request(
    (db, me) => db.lists.find((l) => l.id === listId && canViewList(db, me, l.id)) ?? null,
  );
}

/** What a write can require to be unchanged since the list was read. */
export type ListAsRead = Partial<Pick<List, 'share' | 'updated_at'>>;

/** With `was`, only a list still shared that way is written. */
export async function updateListShare(
  listId: string,
  mode: ListShareMode,
  was: ListAsRead = {},
): Promise<List> {
  const next = parseInput(share, mode);
  return request((db, me) => {
    const list = db.lists.find((l) => l.id === listId && l.owner_id === me);
    if (!list) throw new ApiError('not_allowed');
    const before = list.share;
    const { share: read = before, updated_at = list.updated_at } = was;
    if (before !== read || list.updated_at !== updated_at) throw new SharingChangedError();
    list.share = next;
    list.updated_at = laterThan(list.updated_at);
    syncListLink(db, list, before);
    return list;
  });
}

/** A new category, private until it is shared. The database sets the owner. */
export async function createList(title: string): Promise<List> {
  const next = parseInput(categoryTitle, title);
  return request((db, me) => {
    const createdAt = now();
    const list: List = {
      id: newId(),
      owner_id: me,
      is_main: false,
      title: next,
      share: 'private',
      created_at: createdAt,
      updated_at: createdAt,
    };
    db.lists.push(list);
    return list;
  });
}

export async function renameList(listId: string, title: string): Promise<List> {
  const next = parseInput(categoryTitle, title);
  return request((db, me) => {
    const list = db.lists.find((l) => l.id === listId && l.owner_id === me);
    if (!list) throw new ApiError('not_allowed');
    // lists_title: "All" has none.
    if (list.is_main) throw new ApiError('invalid_input');
    list.title = next;
    list.updated_at = laterThan(list.updated_at);
    return list;
  });
}

/**
 * Its wishes stay. Their places in it, its chosen people, its link and who opened that go with
 * it, in the same statement (cascade). Another person's list is left alone without a word.
 */
export function deleteList(listId: string): Promise<void> {
  return request((db, me) => {
    const list = db.lists.find((l) => l.id === listId && l.owner_id === me);
    if (!list) return;
    if (list.is_main) throw new ApiError('main_list_protected');
    remove(db.lists, (row) => row.id === listId);
    remove(db.list_items, (row) => row.list_id === listId);
    remove(db.list_shares, (row) => row.list_id === listId);
    remove(db.list_links, (row) => row.list_id === listId);
    remove(db.list_link_access, (row) => row.list_id === listId);
  });
}

import { z } from 'zod';

import { ApiError } from './errors';
import { parseInput } from './input';
import { now } from './mock/db';
import { canViewList } from './mock/rules';
import { request } from './mock/server';
import { syncListLink } from './mock/triggers';
import type { List, ListShareMode } from './types';

const share = z.enum(['private', 'contacts', 'people', 'link', 'public']);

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

export async function updateListShare(listId: string, mode: ListShareMode): Promise<List> {
  const next = parseInput(share, mode);
  return request((db, me) => {
    const list = db.lists.find((l) => l.id === listId && l.owner_id === me);
    if (!list) throw new ApiError('not_allowed');
    const before = list.share;
    list.share = next;
    list.updated_at = now();
    syncListLink(db, list, before);
    return list;
  });
}

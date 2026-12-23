import { ApiError } from './errors';
import { newCode, now } from './mock/db';
import { ownsList } from './mock/rules';
import { request } from './mock/server';
import { dropLinkAccess } from './mock/triggers';

/** regenerate_list_link(): the old link stops working for everyone. Returns the new code. */
export function regenerateListLink(listId: string): Promise<string> {
  return request((db, me) => {
    if (!ownsList(db, me, listId)) throw new ApiError('not_allowed');
    const link = db.list_links.find((row) => row.list_id === listId);
    if (!link) throw new ApiError('list_not_shared_by_link');
    link.code = newCode();
    link.created_at = now();
    dropLinkAccess(db, listId);
    return link.code;
  });
}

import { ApiError } from './errors';
import { now } from './mock/db';
import { isBlocked } from './mock/rules';
import { request } from './mock/server';

/** open_list_link(): from now on the caller sees the list. */
export function openListLink(code: string): Promise<{ list_id: string; owner_id: string }> {
  return request((db, me) => {
    const link = db.list_links.find((row) => row.code === code);
    const list = db.lists.find((l) => l.id === link?.list_id && l.share === 'link');
    // One answer for every reason, so a link reveals nothing.
    if (!list || isBlocked(db, me, list.owner_id)) throw new ApiError('link_not_found');
    const opened = db.list_link_access.some((a) => a.list_id === list.id && a.user_id === me);
    if (list.owner_id !== me && !opened) {
      db.list_link_access.push({ list_id: list.id, user_id: me, created_at: now() });
    }
    return { list_id: list.id, owner_id: list.owner_id };
  });
}

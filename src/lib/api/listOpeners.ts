import { ownsList } from './mock/rules';
import { request } from './mock/server';
import type { ListOpener } from './types';

/**
 * The name, never the birthday, of each person who has opened a list's link, contact or not. For
 * the list's owner only: anyone else gets none. A block removes the blocked person's row
 * (blocks_cleanup). The database function behind it is WISH-6's.
 */
export function fetchListOpeners(listId: string): Promise<ListOpener[]> {
  return request((db, me) =>
    ownsList(db, me, listId)
      ? db.list_link_access
          .filter((row) => row.list_id === listId)
          .flatMap((row) =>
            db.profiles
              .filter((profile) => profile.id === row.user_id)
              .map(({ id, display_name }) => ({ user_id: id, display_name })),
          )
      : [],
  );
}

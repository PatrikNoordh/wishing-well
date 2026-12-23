import { ApiError } from './errors';
import { isConnected, ownsList } from './mock/rules';
import { request } from './mock/server';
import { remove } from './mock/triggers';
import type { ListShare } from './types';

/** The chosen people of a list. Only its owner gets any. */
export function fetchListShares(listId: string): Promise<ListShare[]> {
  return request((db, me) =>
    db.list_shares.filter((row) => row.list_id === listId && ownsList(db, me, listId)),
  );
}

/** The chosen people of all the caller's lists, in one request. */
export function fetchMyListShares(): Promise<ListShare[]> {
  return request((db, me) => db.list_shares.filter((row) => ownsList(db, me, row.list_id)));
}

export function addListShare({ list_id, person_id }: ListShare): Promise<void> {
  return request((db, me) => {
    if (!ownsList(db, me, list_id) || !isConnected(db, me, person_id)) {
      throw new ApiError('not_allowed');
    }
    if (db.list_shares.some((r) => r.list_id === list_id && r.person_id === person_id)) {
      throw new ApiError('unknown');
    }
    db.list_shares.push({ list_id, person_id });
  });
}

export function removeListShare({ list_id, person_id }: ListShare): Promise<void> {
  return request((db, me) => {
    if (!ownsList(db, me, list_id)) return;
    remove(db.list_shares, (r) => r.list_id === list_id && r.person_id === person_id);
  });
}

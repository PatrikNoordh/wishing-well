import { ApiError } from './errors';
import { now } from './mock/db';
import { request } from './mock/server';
import { cleanUpBlock, remove } from './mock/triggers';
import type { Block } from './types';

/** Who the caller has blocked. The blocked person gets no row. */
export function fetchBlocks(): Promise<Block[]> {
  return request((db, me) => db.blocks.filter((block) => block.blocker_id === me));
}

export function blockPerson(personId: string): Promise<void> {
  return request((db, me) => {
    if (personId === me) throw new ApiError('invalid_input');
    const known = db.profiles.some((p) => p.id === personId);
    const done = db.blocks.some((b) => b.blocker_id === me && b.blocked_id === personId);
    if (!known || done) throw new ApiError('unknown');
    db.blocks.push({ blocker_id: me, blocked_id: personId, created_at: now() });
    cleanUpBlock(db, me, personId);
  });
}

export function unblockPerson(personId: string): Promise<void> {
  return request((db, me) => {
    remove(db.blocks, (b) => b.blocker_id === me && b.blocked_id === personId);
  });
}

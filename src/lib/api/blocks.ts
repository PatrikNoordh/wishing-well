import { ApiError } from './errors';
import { now } from './mock/db';
import { request } from './mock/server';
import { cleanUpBlock, remove } from './mock/triggers';
import type { Block, BlockedPerson } from './types';

/** Who the caller has blocked. The blocked person gets no row. */
export function fetchBlocks(): Promise<Block[]> {
  return request((db, me) => db.blocks.filter((block) => block.blocker_id === me));
}

/** blocked_people(): a name, never a birthday, as a block closes the profile. By name. */
export function fetchBlockedPeople(): Promise<BlockedPerson[]> {
  return request((db, me) =>
    db.blocks
      .filter((block) => block.blocker_id === me)
      .flatMap((block) =>
        db.profiles
          .filter((profile) => profile.id === block.blocked_id)
          .map(({ id, display_name }) => ({ user_id: id, display_name })),
      )
      .sort((a, b) => a.display_name.localeCompare(b.display_name)),
  );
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

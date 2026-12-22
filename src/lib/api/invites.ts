import { INVITE_MAX_DAYS } from '@/lib/constants';

import { newCode, newId } from './mock/db';
import { request } from './mock/server';
import { remove } from './mock/triggers';
import type { Invite } from './types';

const DAY_MS = 24 * 60 * 60 * 1000;

/** The caller's invites that nobody has accepted, newest first. */
export function fetchInvites(): Promise<Invite[]> {
  return request((db, me) =>
    db.invites
      .filter((i) => i.inviter_id === me && i.accepted_at === null)
      .reverse()
      .sort((a, b) => b.created_at.localeCompare(a.created_at)),
  );
}

export function createInvite(): Promise<Invite> {
  return request((db, me) => {
    const created = Date.now();
    const invite: Invite = {
      id: newId(),
      code: newCode(),
      inviter_id: me,
      created_at: new Date(created).toISOString(),
      expires_at: new Date(created + INVITE_MAX_DAYS * DAY_MS).toISOString(),
      accepted_by: null,
      accepted_at: null,
    };
    db.invites.push(invite);
    return invite;
  });
}

export function revokeInvite(inviteId: string): Promise<void> {
  return request((db, me) => {
    remove(db.invites, (i) => i.id === inviteId && i.inviter_id === me);
  });
}

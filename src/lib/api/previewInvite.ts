import { isBlocked } from './mock/rules';
import { request } from './mock/server';

export type InvitePreview = { inviter_name: string; expires_at: string };

/** preview_invite(): null for an unknown, used or expired code, and across a block. */
export function previewInvite(code: string): Promise<InvitePreview | null> {
  return request((db, me) => {
    const invite = db.invites.find((i) => i.code === code);
    if (!invite || invite.accepted_at !== null || Date.parse(invite.expires_at) <= Date.now()) {
      return null;
    }
    const inviter = db.profiles.find((p) => p.id === invite.inviter_id);
    if (!inviter || isBlocked(db, me, inviter.id)) return null;
    return { inviter_name: inviter.display_name, expires_at: invite.expires_at };
  });
}

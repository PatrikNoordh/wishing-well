import { ApiError } from './errors';
import { newId, now } from './mock/db';
import { isBlocked, isConnected } from './mock/rules';
import { request } from './mock/server';

/** accept_invite(): the two become contacts. Returns the connection id. */
export function acceptInvite(code: string): Promise<string> {
  return request((db, me) => {
    const invite = db.invites.find((i) => i.code === code);
    if (!invite) throw new ApiError('invite_not_found');
    if (invite.accepted_at !== null) throw new ApiError('invite_used');
    if (Date.parse(invite.expires_at) <= Date.now()) throw new ApiError('invite_expired');
    if (invite.inviter_id === me) throw new ApiError('invite_own');
    // Across a block, the invite looks like it does not exist.
    if (isBlocked(db, me, invite.inviter_id)) throw new ApiError('invite_not_found');
    if (isConnected(db, me, invite.inviter_id)) throw new ApiError('already_connected');

    const [user_a, user_b] = [invite.inviter_id, me].sort();
    const connection = { id: newId(), user_a, user_b, created_at: now() };
    db.connections.push(connection);
    invite.accepted_by = me;
    invite.accepted_at = connection.created_at;
    return connection.id;
  });
}

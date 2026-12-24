// The link of an invite, as it is sent to someone. lib/afterSignIn reads it back.
import { INVITE_LINK_PREFIX } from '@/lib/constants';

export const inviteLinkUrl = (code: string) => `${INVITE_LINK_PREFIX}${code}`;

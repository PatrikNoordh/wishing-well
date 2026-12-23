// The link to a list shared by link, as it is sent to someone. lib/afterSignIn reads it back.
import { LIST_LINK_PREFIX } from '@/lib/constants';

export const listLinkUrl = (code: string) => `${LIST_LINK_PREFIX}${code}`;

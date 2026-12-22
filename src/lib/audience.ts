// Who sees the owner's own wishes and lists, for the glass label and the sharing line. It only
// describes: what others can read is decided by RLS. Reservations play no part in it.
import type { List, ListItem, ListShare, ListShareMode, Wish, WishAudience } from '@/lib/api/types';

export type Audience =
  | { kind: 'onlyMe' }
  | { kind: 'contacts' }
  | { kind: 'people'; names: string[] }
  | { kind: 'link' }
  // Not known: a read is on its way, or one failed. Never shown as "Only me".
  | { kind: 'checking' }
  | { kind: 'unknown' };

export type Person = { id: string; name: string };

// Contacts are given by name, so the names come out in that order.
function chosen(ids: readonly string[], contacts: readonly Person[]): Audience {
  const names = contacts.filter(({ id }) => ids.includes(id)).map(({ name }) => name);
  return names.length > 0 ? { kind: 'people', names } : { kind: 'onlyMe' };
}

// "public" has no screen in v1. It reaches at least as far as a link.
const reachesAnyone = (share: ListShareMode) => share === 'link' || share === 'public';

/** Who several of the owner's lists reach together: the widest of them wins. */
export function listsAudience(
  lists: readonly List[],
  shares: readonly ListShare[],
  contacts: readonly Person[],
): Audience {
  if (lists.some((list) => reachesAnyone(list.share))) return { kind: 'link' };
  if (lists.some((list) => list.share === 'contacts')) return { kind: 'contacts' };
  const listIds = lists.filter((list) => list.share === 'people').map((list) => list.id);
  return chosen(
    shares.filter((share) => listIds.includes(share.list_id)).map((share) => share.person_id),
    contacts,
  );
}

type Sharing = {
  lists: readonly List[];
  items: readonly ListItem[];
  shares: readonly ListShare[];
  audiences: readonly WishAudience[];
  contacts: readonly Person[];
};

/** The wish's own choice wins over its lists. Every wish is in the main list. */
export function wishAudienceOf(wish: Wish, sharing: Sharing): Audience {
  if (wish.audience === 'only_me') return { kind: 'onlyMe' };
  if (wish.audience === 'people') {
    const ids = sharing.audiences.filter((row) => row.wish_id === wish.id);
    return chosen(
      ids.map((row) => row.person_id),
      sharing.contacts,
    );
  }
  const inLists = sharing.lists.filter(
    (list) =>
      list.is_main ||
      sharing.items.some((item) => item.wish_id === wish.id && item.list_id === list.id),
  );
  return listsAudience(inLists, sharing.shares, sharing.contacts);
}

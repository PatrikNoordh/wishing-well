// Who sees the owner's own wishes and lists, for the glass label and the sharing line. It only
// describes: what others can read is decided by RLS. Reservations play no part in it.
import type { List, ListItem, ListShare, ListShareMode, Wish, WishAudience } from '@/lib/api/types';

// Who one list is shared with.
export type ListAudience =
  | { kind: 'onlyMe' }
  | { kind: 'contacts' }
  | { kind: 'people'; names: string[] }
  | { kind: 'link' }
  // Not known: a read is on its way, or one failed. Never shown as "Only me".
  | { kind: 'checking' }
  | { kind: 'unknown' };

// Who sees a wish. A link reaches those who opened it, and contacts see a wish without it, so
// the two are named together: one never stands in for the other.
export type Audience =
  ListAudience | { kind: 'contactsAndLink' } | { kind: 'peopleAndLink'; names: string[] };

export type Person = { id: string; name: string };

// Contacts are given by name, so the names come out in that order.
function chosen(ids: readonly string[], contacts: readonly Person[]) {
  const names = contacts.filter(({ id }) => ids.includes(id)).map(({ name }) => name);
  return names.length > 0 ? ({ kind: 'people', names } as const) : ({ kind: 'onlyMe' } as const);
}

// "public" has no screen in v1. It reaches at least as far as a link.
const reachesAnyone = (share: ListShareMode) => share === 'link' || share === 'public';

// The contacts several lists reach: all of them, or those chosen for any of the lists.
function invited(
  lists: readonly List[],
  shares: readonly ListShare[],
  contacts: readonly Person[],
) {
  if (lists.some((list) => list.share === 'contacts')) return { kind: 'contacts' } as const;
  const listIds = lists.filter((list) => list.share === 'people').map((list) => list.id);
  return chosen(
    shares.filter((share) => listIds.includes(share.list_id)).map((share) => share.person_id),
    contacts,
  );
}

/** Who one of the owner's lists is shared with. */
export function listAudience(
  list: List,
  shares: readonly ListShare[],
  contacts: readonly Person[],
): ListAudience {
  return reachesAnyone(list.share) ? { kind: 'link' } : invited([list], shares, contacts);
}

/** Who several of the owner's lists reach together. */
export function listsAudience(
  lists: readonly List[],
  shares: readonly ListShare[],
  contacts: readonly Person[],
): Audience {
  const audience = invited(lists, shares, contacts);
  if (!lists.some((list) => reachesAnyone(list.share))) return audience;
  switch (audience.kind) {
    case 'contacts':
      return { kind: 'contactsAndLink' };
    case 'people':
      return { kind: 'peopleAndLink', names: audience.names };
    case 'onlyMe':
      return { kind: 'link' };
  }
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

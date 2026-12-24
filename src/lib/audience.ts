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

export type Sharing = {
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
  const inLists = sharing.lists.filter((list) => isIn(wish, list, sharing.items));
  return listsAudience(inLists, sharing.shares, sharing.contacts);
}

// Everyone a list or a wish reaches: contacts, and whoever opens a link. Each link has its own
// openers, so links are told apart. `later` is the contacts added from now on, whom a list shared
// with all contacts reaches too, also while there is none.
type Reach = { people: string[]; links: string[]; later: boolean };

export function reachOf(lists: readonly List[], { shares, contacts }: Sharing): Reach {
  const everyContact = lists.some((list) => list.share === 'contacts');
  return {
    people: contacts
      .map((contact) => contact.id)
      .filter(
        (id) =>
          everyContact ||
          lists.some(
            (list) =>
              list.share === 'people' &&
              shares.some((share) => share.list_id === list.id && share.person_id === id),
          ),
      ),
    links: lists.filter((list) => reachesAnyone(list.share)).map((list) => list.id),
    later: everyContact,
  };
}

/**
 * Whether one contact can see anything of the owner's: a list shared with them or with all
 * contacts, a link they have opened, or a wish they were chosen for.
 */
export function seesSomething(
  personId: string,
  wishes: readonly Wish[],
  sharing: Sharing,
  opened: readonly { user_id: string }[],
): boolean {
  return (
    reachOf(sharing.lists, sharing).people.includes(personId) ||
    opened.some((access) => access.user_id === personId) ||
    wishes.some(
      (wish) =>
        wish.audience === 'people' &&
        sharing.audiences.some((row) => row.wish_id === wish.id && row.person_id === personId),
    )
  );
}

export const isIn = (wish: Wish, list: List, items: readonly ListItem[]) =>
  list.is_main || items.some((item) => item.wish_id === wish.id && item.list_id === list.id);

/**
 * Whether someone who is not reached by `list` can see one of its wishes: through another list,
 * "All" included, or the wish's own choice. `besidesAll` leaves "All" out, for a category,
 * whose sheet says on its own who sees "All".
 */
export function othersSee(
  list: List,
  wishes: readonly Wish[],
  sharing: Sharing,
  { besidesAll = false } = {},
): boolean {
  const own = reachOf([list], sharing);
  // With no contact yet, only this can say that others will come to see them.
  const noContacts = sharing.contacts.length === 0;
  const through = sharing.lists.filter((other) => !(besidesAll && other.is_main));
  return wishes
    .filter((wish) => isIn(wish, list, sharing.items))
    .some((wish) => {
      if (wish.audience === 'only_me') return false;
      const reach =
        wish.audience === 'people'
          ? {
              people: sharing.contacts
                .map((contact) => contact.id)
                .filter((id) =>
                  sharing.audiences.some((row) => row.wish_id === wish.id && row.person_id === id),
                ),
              links: [],
              later: false,
            }
          : reachOf(
              through.filter((other) => isIn(wish, other, sharing.items)),
              sharing,
            );
      return (
        (noContacts && reach.later && !own.later) ||
        reach.people.some((id) => !own.people.includes(id)) ||
        reach.links.some((id) => !own.links.includes(id))
      );
    });
}

// The line under one of my lists. It is about the list, but never says "Only you" while someone
// else can see a wish in it.
export type ListLine = ListAudience | { kind: 'notShared' };

export function listLine(list: List, wishes: readonly Wish[], sharing: Sharing): ListLine {
  const audience = listAudience(list, sharing.shares, sharing.contacts);
  return audience.kind === 'onlyMe' && othersSee(list, wishes, sharing)
    ? { kind: 'notShared' }
    : audience;
}

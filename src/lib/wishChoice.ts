// A wish's own choice of who sees it: what a choice comes to, and what it takes to save it. It
// only describes and plans: RLS decides who sees what. Reservations play no part in it.
import type { ListLinkAccess, Wish, WishAudienceMode } from '@/lib/api/types';

import { isIn, listAudience, reachOf, type ListAudience, type Sharing } from './audience';
import { ticked, type Ticks } from './sharing';

// With who has opened the links of my lists: a contact can see a wish only that way.
export type WishFacts = Sharing & { openers: readonly ListLinkAccess[] };

const listsOf = (wish: Wish, { lists, items }: Sharing) =>
  lists.filter((list) => isIn(wish, list, items));

/** The contacts who see the wish now, however they got to. */
export function contactsSeeing(wish: Wish, facts: WishFacts): string[] {
  if (wish.audience === 'only_me') return [];
  const contacts = facts.contacts.map((contact) => contact.id);
  if (wish.audience === 'people') {
    return contacts.filter((id) =>
      facts.audiences.some((row) => row.wish_id === wish.id && row.person_id === id),
    );
  }
  const lists = listsOf(wish, facts);
  const reach = reachOf(lists, facts);
  return contacts.filter(
    (id) =>
      reach.people.includes(id) ||
      lists.some(
        (list) =>
          list.share === 'public' ||
          (list.share === 'link' &&
            facts.openers.some((row) => row.list_id === list.id && row.user_id === id)),
      ),
  );
}

export type Via = { id: string; title: string | null; audience: ListAudience };

/** The shared lists the wish is in, whatever its own choice says now. */
export function viaLists(wish: Wish, sharing: Sharing): Via[] {
  return listsOf(wish, sharing)
    .map((list) => ({
      id: list.id,
      title: list.title,
      audience: listAudience(list, sharing.shares, sharing.contacts),
    }))
    .filter((via) => via.audience.kind !== 'onlyMe');
}

/**
 * Who would see the wish if `choice` were saved, as one value: two that differ say that the
 * words a person chose by are no longer true. `ticks` are the boxes tapped under "people".
 */
export function outcomeOf(
  wish: Wish,
  choice: WishAudienceMode,
  ticks: Ticks,
  facts: WishFacts,
): string {
  switch (choice) {
    case 'only_me':
      return choice;
    case 'people':
      return `${choice}:${ticked(contactsSeeing(wish, facts), ticks).join()}`;
    case 'lists': {
      const { people, links, later } = reachOf(listsOf(wish, facts), facts);
      return `${choice}:${[...people].sort().join()}:${[...links].sort().join()}:${later}`;
    }
  }
}

export type WishWrite =
  { kind: 'remove' | 'add'; personId: string } | { kind: 'audience'; audience: WishAudienceMode };

/**
 * The writes, in the order that never lets too many see the wish when one of them fails: people
 * are taken out first, then added, and the choice itself is switched last. Chosen people count
 * only while the wish is theirs to see, so until the switch they change nothing, unless it
 * already is: then each one added is one of those chosen.
 *
 * After any change of the people the choice is written too, also when it is so already: the
 * write moves `updated_at`, which is how a save on another phone, read before this one, finds
 * that it has been passed. "Only me" is always written, which also tells the form of a new
 * wish there that who sees it has been chosen (useSaveWish).
 *
 * `chosen` is everyone in wish_audience now, also left from an earlier choice.
 */
export function wishWrites(
  wish: { audience: WishAudienceMode; chosen: readonly string[] },
  choice: WishAudienceMode,
  people: readonly string[],
): WishWrite[] {
  const rows: WishWrite[] =
    choice === 'people'
      ? [
          ...wish.chosen
            .filter((id) => !people.includes(id))
            .map((personId) => ({ kind: 'remove', personId }) as const),
          ...people
            .filter((id) => !wish.chosen.includes(id))
            .map((personId) => ({ kind: 'add', personId }) as const),
        ]
      : [];
  const nothing = rows.length === 0 && choice === wish.audience && choice !== 'only_me';
  return nothing ? rows : [...rows, { kind: 'audience', audience: choice }];
}

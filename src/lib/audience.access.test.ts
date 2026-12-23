// What the sharing line and the Share sheet say, held against what the access rules give each
// person, in many made-up worlds. The same ones every run.
import type { List, ListShareMode, Wish, WishAudienceMode } from '@/lib/api/types';
import { addUser, emptyDb, type Db } from '@/lib/api/mock/db';
import { canViewList, canViewWish } from '@/lib/api/mock/rules';

import { listAudience, listLine, othersSee, wishAudienceOf, type Audience } from './audience';
import { contactsSeeing, outcomeOf, viaLists, wishWrites } from './wishChoice';

const WORLDS = 2000;
const OWNER = 'anna';
const CONTACTS = ['bo', 'cleo', 'eve'];

// A small seeded generator (mulberry32).
function random(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A world of one owner, three contacts and a stranger behind each link. */
function world(seed: number, contactsOpenLinks: boolean) {
  const next = random(seed);
  const pick = <T>(values: readonly T[]) => values[Math.floor(next() * values.length)];
  const some = <T>(values: readonly T[]) => values.filter(() => next() < 0.35);
  const db: Db = emptyDb();
  addUser(db, OWNER, OWNER);
  CONTACTS.forEach((id) => {
    addUser(db, id, id);
    db.connections.push({ id, user_a: OWNER, user_b: id, created_at: '' });
  });
  const share = () => pick<ListShareMode>(['private', 'private', 'contacts', 'people', 'link']);
  const main = db.lists.find((list) => list.owner_id === OWNER)!;
  const categories = ['one', 'two', 'three'].slice(0, Math.floor(next() * 4)).map((id): List => ({
    id,
    owner_id: OWNER,
    is_main: false,
    title: id,
    share: 'private',
    created_at: '',
    updated_at: '',
  }));
  db.lists.push(...categories);
  const lists = [main, ...categories];
  lists.forEach((list) => {
    list.share = share();
    // Also left over from an earlier choice.
    some(CONTACTS).forEach((person_id) => db.list_shares.push({ list_id: list.id, person_id }));
    if (list.share !== 'link') return;
    const stranger = `stranger-${list.id}`;
    addUser(db, stranger, stranger);
    db.list_link_access.push({ list_id: list.id, user_id: stranger, created_at: '' });
    if (contactsOpenLinks) {
      some(CONTACTS).forEach((user_id) =>
        db.list_link_access.push({ list_id: list.id, user_id, created_at: '' }),
      );
    }
  });
  const wishes = Array.from({ length: Math.floor(next() * 4) }, (_, n): Wish => ({
    id: `wish-${n}`,
    owner_id: OWNER,
    title: `wish-${n}`,
    note: null,
    url: null,
    price: null,
    currency: null,
    store_name: null,
    image_path: null,
    audience: pick<WishAudienceMode>(['lists', 'lists', 'lists', 'people', 'only_me']),
    created_at: '',
    updated_at: '',
  }));
  db.wishes.push(...wishes);
  wishes.forEach((wish) => {
    some(categories).forEach((list) =>
      db.list_items.push({ list_id: list.id, wish_id: wish.id, created_at: '' }),
    );
    some(CONTACTS).forEach((person_id) => db.wish_audience.push({ wish_id: wish.id, person_id }));
  });
  const sharing = {
    lists,
    items: db.list_items,
    shares: db.list_shares,
    audiences: db.wish_audience,
    contacts: CONTACTS.map((id) => ({ id, name: id })),
  };
  const others = db.profiles.map((p) => p.id).filter((id) => id !== OWNER);
  const inList = (list: List) =>
    wishes.filter(
      (wish) =>
        list.is_main || db.list_items.some((i) => i.list_id === list.id && i.wish_id === wish.id),
    );
  /** Does anyone see a wish of the list without seeing the list? */
  const beyond = (list: List, of: Db = db) =>
    others.some(
      (person) =>
        !canViewList(of, person, list.id) &&
        inList(list).some((wish) => canViewWish(of, person, wish.id)),
    );
  return { db, sharing, main, lists, wishes, others, inList, beyond };
}

const seeds = Array.from({ length: WORLDS }, (_, n) => n + 1);

/** The first few worlds where `wrong` finds something to say. */
function failures(contactsOpenLinks: boolean, wrong: (w: ReturnType<typeof world>) => string[]) {
  return seeds
    .flatMap((seed) => wrong(world(seed, contactsOpenLinks)).map((text) => `${seed}: ${text}`))
    .slice(0, 5);
}

const people = (audience: Audience) => ('names' in audience ? audience.names : []);

// So that the checks below are not passing on worlds where nothing happens.
it('covers every line, and notes both ways', () => {
  const worlds = seeds.map((seed) => world(seed, false));
  const lines = worlds.flatMap((w) =>
    w.lists.map((list) => listLine(list, w.wishes, w.sharing).kind),
  );
  const noted = worlds.flatMap((w) =>
    drafts(w).map(({ list, sharing }) => othersSee(list, w.wishes, sharing)),
  );
  (['onlyMe', 'notShared', 'contacts', 'people', 'link'] as const).forEach((kind) =>
    expect(lines.filter((line) => line === kind).length).toBeGreaterThan(WORLDS / 10),
  );
  [true, false].forEach((answer) =>
    expect(noted.filter((note) => note === answer).length).toBeGreaterThan(WORLDS / 10),
  );
});

describe('the line under a list', () => {
  it('says who sees it, and "Only you" only when nobody sees anything in it', () => {
    expect(
      failures(false, ({ db, sharing, lists, wishes, others, inList, beyond }) =>
        lists.flatMap((list) => {
          const line = listLine(list, wishes, sharing);
          const viewers = others.filter((person) => canViewList(db, person, list.id));
          const right = {
            onlyMe: viewers.length === 0 && !beyond(list),
            notShared: viewers.length === 0 && beyond(list),
            contacts: CONTACTS.every((id) => viewers.includes(id)),
            people: viewers.join() === ('names' in line ? line.names : []).join(),
            link: list.share === 'link',
            checking: false,
            unknown: false,
          }[line.kind];
          return right ? [] : [`${list.id} (${inList(list).length}) says ${line.kind}`];
        }),
      ),
    ).toEqual([]);
  });
});

describe('the label of a wish', () => {
  it('names exactly who sees it', () => {
    expect(
      failures(false, ({ db, sharing, wishes }) =>
        wishes.flatMap((wish) => {
          const label = wishAudienceOf(wish, sharing);
          const seeing = (ids: string[]) => ids.filter((id) => canViewWish(db, id, wish.id));
          const byLink = db.profiles.some(
            (p) => p.id.startsWith('stranger-') && canViewWish(db, p.id, wish.id),
          );
          const contacts = ['contacts', 'contactsAndLink'].includes(label.kind)
            ? CONTACTS
            : people(label);
          const linked = ['link', 'contactsAndLink', 'peopleAndLink'].includes(label.kind);
          return seeing(CONTACTS).join() === contacts.join() && byLink === linked
            ? []
            : [`${wish.id} says ${label.kind}`];
        }),
      ),
    ).toEqual([]);
  });
});

// The sheet on a list, with each choice it offers made but not yet saved.
function drafts({ db, sharing, lists }: ReturnType<typeof world>) {
  return lists.flatMap((list) => {
    const choices: ListShareMode[] = ['private', 'contacts', 'people'];
    if (list.share === 'link') choices.push('link');
    const chosen = db.list_shares.filter((s) => s.list_id === list.id).map((s) => s.person_id);
    return choices.map((share) => {
      const draft = { ...list, share };
      const after = { ...db, lists: db.lists.map((l) => (l.id === list.id ? draft : l)) };
      return {
        name: `${list.id} as ${share} (${chosen.join() || 'nobody'} chosen)`,
        list: draft,
        after,
        sharing: { ...sharing, lists: sharing.lists.map((l) => (l.id === list.id ? draft : l)) },
      };
    });
  });
}

describe.each([
  ['no contact has opened a link', false],
  ['contacts have opened links', true],
])('the notes in the Share sheet, when %s', (_name, opened) => {
  it('never leaves out that others see the wishes', () => {
    expect(
      failures(opened, (w) =>
        drafts(w).flatMap(({ name, list, after, sharing }) => {
          if (!w.beyond(list, after)) return [];
          if (list.is_main) return othersSee(list, w.wishes, sharing) ? [] : [name];
          // A category also has the line about "All", whenever "All" reaches anyone.
          const all = listAudience(sharing.lists[0], sharing.shares, sharing.contacts);
          return all.kind !== 'onlyMe' || othersSee(list, w.wishes, sharing, { besidesAll: true })
            ? []
            : [name];
        }),
      ),
    ).toEqual([]);
  });
});

describe('the notes in the Share sheet', () => {
  it('says that others see the wishes only when someone does', () => {
    expect(
      failures(false, (w) =>
        drafts(w).flatMap(({ name, list, after, sharing }) => {
          if (list.is_main) {
            return othersSee(list, w.wishes, sharing) === w.beyond(list, after) ? [] : [name];
          }
          // Without "All": what the other categories and the wishes' own choices give.
          const without = {
            ...after,
            lists: after.lists.map((l) => (l.is_main ? { ...l, share: 'private' as const } : l)),
          };
          return othersSee(list, w.wishes, sharing, { besidesAll: true }) ===
            w.beyond(list, without)
            ? []
            : [name];
        }),
      ),
    ).toEqual([]);
  });
});

// The "Who can see this?" sheet of a wish: what it says, and what each choice in it comes to.
describe.each([
  ['no contact has opened a link', false],
  ['contacts have opened links', true],
])('a wish’s own choice, when %s', (_name, opened) => {
  const facts = ({ db, sharing }: ReturnType<typeof world>) => ({
    ...sharing,
    openers: db.list_link_access,
  });

  it('starts "Only chosen people" with exactly the contacts who see it now', () => {
    expect(
      failures(opened, (w) =>
        w.wishes.flatMap((wish) => {
          const seeing = CONTACTS.filter((id) => canViewWish(w.db, id, wish.id));
          return contactsSeeing(wish, facts(w)).join() === seeing.join() ? [] : [wish.id];
        }),
      ),
    ).toEqual([]);
  });

  it('says under "Same as the lists" everyone who would see it through them', () => {
    expect(
      failures(opened, (w) =>
        w.wishes.flatMap((wish) => {
          const via = viaLists(wish, w.sharing);
          wish.audience = 'lists';
          return w.others.flatMap((person) => {
            const said = via.some(({ id, audience }) =>
              audience.kind === 'link'
                ? canViewList(w.db, person, id)
                : audience.kind === 'contacts'
                  ? CONTACTS.includes(person)
                  : 'names' in audience && audience.names.includes(person),
            );
            return said === canViewWish(w.db, person, wish.id) ? [] : [`${wish.id} ${person}`];
          });
        }),
      ),
    ).toEqual([]);
  });

  it('lets in only those it named, also when a save stops at any write', () => {
    const next = random(1);
    expect(
      failures(opened, (w) =>
        w.wishes.flatMap((wish) => {
          const choice = (['lists', 'people', 'only_me'] as const)[Math.floor(next() * 3)];
          const ticks = new Map(
            CONTACTS.filter(() => next() < 0.3).map((id) => [id, next() < 0.5]),
          );
          const seeing = () => w.others.filter((id) => canViewWish(w.db, id, wish.id));
          const before = seeing();
          const said = outcomeOf(wish, choice, ticks, facts(w));
          const named = said.startsWith('people:') ? said.slice(7).split(',').filter(Boolean) : [];
          const rows = w.db.wish_audience.filter((row) => row.wish_id === wish.id);
          const writes = wishWrites(
            { audience: wish.audience, chosen: rows.map((row) => row.person_id) },
            choice,
            named,
          );
          // Who would see it once all is written, through the lists or as named.
          const through = w.others.filter((id) =>
            canViewWish({ ...w.db, wishes: [{ ...wish, audience: 'lists' }] }, id, wish.id),
          );
          const comesTo: Record<WishAudienceMode, string[]> = {
            only_me: [],
            people: named,
            lists: through,
          };
          const after = comesTo[choice];
          const wrong: string[] = [];
          for (const write of writes) {
            if (write.kind === 'audience') wish.audience = write.audience;
            else if (write.kind === 'add') {
              w.db.wish_audience.push({ wish_id: wish.id, person_id: write.personId });
            } else {
              const at = w.db.wish_audience.findIndex(
                (row) => row.wish_id === wish.id && row.person_id === write.personId,
              );
              w.db.wish_audience.splice(at, 1);
            }
            if (seeing().some((id) => !before.includes(id) && !after.includes(id))) {
              wrong.push(`${wish.id} too many half way to ${choice}`);
            }
          }
          if (seeing().sort().join() !== [...after].sort().join()) {
            wrong.push(`${wish.id} as ${choice}: ${seeing().join()} is not ${after.join()}`);
          }
          return wrong;
        }),
      ),
    ).toEqual([]);
  });
});

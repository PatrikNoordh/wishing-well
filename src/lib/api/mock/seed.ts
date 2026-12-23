// Made-up people and products. No real people.
import { DAY_MS, INVITE_MAX_DAYS } from '@/lib/constants';

import type { ListShareMode, Wish } from '../types';
import { addUser, emptyDb, newId, type Db } from './db';

const person = (n: number, name: string) => ({
  id: `00000000-0000-4000-a000-00000000000${n}`,
  name,
});

export const PEOPLE = {
  owner: person(1, 'Anna'),
  // Sees "Christmas", and the one wish chosen for him.
  contact: person(2, 'Bo'),
  // Sees "Christmas" and "Home decor".
  otherContact: person(3, 'Cleo'),
  stranger: person(4, 'Dan'),
};

// Fixed codes, so an invite or a list link can be opened by hand.
export const SEED_CODES = {
  birthdayLink: 'b1'.repeat(16),
  inviteFromOwner: 'a1'.repeat(16),
  inviteFromStranger: 'd1'.repeat(16),
};

const CREATED = '2026-12-01T12:00:00.000Z';

export function createSeed(): Db {
  const db = emptyDb();
  const { owner, contact, otherContact, stranger } = PEOPLE;
  addUser(db, owner.id, owner.name, '1992-03-14');
  addUser(db, contact.id, contact.name, '1990-01-03');
  addUser(db, otherContact.id, otherContact.name);
  addUser(db, stranger.id, stranger.name);

  const connect = (a: string, b: string) =>
    db.connections.push({ id: newId(), user_a: a, user_b: b, created_at: CREATED });
  connect(owner.id, contact.id);
  connect(owner.id, otherContact.id);

  const category = (ownerId: string, title: string, share: ListShareMode) => {
    const id = newId();
    db.lists.push({
      id,
      owner_id: ownerId,
      is_main: false,
      title,
      share,
      created_at: CREATED,
      updated_at: CREATED,
    });
    return id;
  };
  const wish = (
    ownerId: string,
    title: string,
    lists: string[] = [],
    fields: Partial<Wish> = {},
  ) => {
    const id = newId();
    db.wishes.push({
      id,
      owner_id: ownerId,
      title,
      note: null,
      url: null,
      price: null,
      currency: null,
      store_name: null,
      image_path: null,
      audience: 'lists',
      created_at: CREATED,
      updated_at: CREATED,
      ...fields,
    });
    lists.forEach((list_id) => db.list_items.push({ list_id, wish_id: id, created_at: CREATED }));
    return id;
  };
  const price = (amount: number) => ({ price: amount, currency: 'SEK' });

  const christmas = category(owner.id, 'Christmas', 'contacts');
  const homeDecor = category(owner.id, 'Home decor', 'people');
  const forBo = category(owner.id, 'Present for Bo', 'private');
  const birthday = category(owner.id, 'Birthday', 'link');
  db.list_shares.push({ list_id: homeDecor, person_id: otherContact.id });
  db.list_links.push({ list_id: birthday, code: SEED_CODES.birthdayLink, created_at: CREATED });

  wish(owner.id, 'Reading lamp', [christmas, homeDecor], {
    ...price(549),
    store_name: 'Example Lighting',
    url: 'https://example.com/reading-lamp',
  });
  const book = wish(owner.id, 'Cookbook', [christmas], price(249));
  wish(owner.id, 'Ceramic vase', [homeDecor], price(329.5));
  wish(owner.id, 'Sofa', [], { note: 'Two seats, dark green.' });
  wish(owner.id, 'Coffee grinder', [birthday], price(899));
  const headphones = wish(owner.id, 'Headphones', [], { ...price(1290), audience: 'people' });
  db.wish_audience.push({ wish_id: headphones, person_id: contact.id });
  wish(owner.id, 'Journal', [christmas], { audience: 'only_me' });
  wish(owner.id, 'Wool socks', [forBo], price(129));

  const boMain = db.lists.find((list) => list.owner_id === contact.id && list.is_main);
  if (boMain) boMain.share = 'contacts';
  wish(contact.id, 'Running shoes', [], price(1199));
  const boardGame = wish(contact.id, 'Board game', [], price(399));
  const garden = category(otherContact.id, 'Garden', 'contacts');
  wish(otherContact.id, 'Watering can', [garden], price(179));
  wish(stranger.id, 'Tent');

  // Each has bought something. Anna must never learn about the cookbook.
  db.reservations.push({ wish_id: book, reserved_by: contact.id, created_at: CREATED });
  db.reservations.push({ wish_id: boardGame, reserved_by: owner.id, created_at: CREATED });

  const invite = (inviterId: string, code: string) =>
    db.invites.push({
      id: newId(),
      code,
      inviter_id: inviterId,
      created_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + INVITE_MAX_DAYS * DAY_MS).toISOString(),
      accepted_by: null,
      accepted_at: null,
    });
  invite(owner.id, SEED_CODES.inviteFromOwner);
  invite(stranger.id, SEED_CODES.inviteFromStranger);

  return db;
}

/** Many made-up wishes, every third in the first category, to try the app with a long list. */
export function addManyWishes(db: Db, ownerId: string, count: number) {
  const category = db.lists.find((list) => list.owner_id === ownerId && !list.is_main);
  for (let n = 1; n <= count; n += 1) {
    const id = newId();
    db.wishes.push({
      id,
      owner_id: ownerId,
      title: `Thing ${n}`,
      note: null,
      url: null,
      price: null,
      currency: null,
      store_name: null,
      image_path: null,
      audience: 'lists',
      created_at: CREATED,
      updated_at: CREATED,
    });
    if (category && n % 3 === 0) {
      db.list_items.push({ list_id: category.id, wish_id: id, created_at: CREATED });
    }
  }
}

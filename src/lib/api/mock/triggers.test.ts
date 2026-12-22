import { addUser, emptyDb, type Db } from './db';
import { cleanUpBlock, endConnection } from './triggers';

const PEOPLE = ['a', 'b', 'c'];
const PAIRS = PEOPLE.flatMap((from) => PEOPLE.filter((to) => to !== from).map((to) => [from, to]));

/** Everyone a contact of everyone, and each has reserved, been chosen and opened a link. */
function everything(): Db {
  const db = emptyDb();
  for (const id of PEOPLE) addUser(db, id, id);
  const listOf = (owner: string) => db.lists.find((l) => l.owner_id === owner)!.id;
  db.connections.push(
    { id: '1', user_a: 'a', user_b: 'b', created_at: '' },
    { id: '2', user_a: 'a', user_b: 'c', created_at: '' },
    { id: '3', user_a: 'b', user_b: 'c', created_at: '' },
  );
  for (const [from, to] of PAIRS) {
    // `from`'s things that `to` has a part in.
    const wish_id = `${from}>${to}`;
    db.wishes.push({ id: wish_id, owner_id: from } as Db['wishes'][number]);
    db.reservations.push({ wish_id, reserved_by: to, created_at: '' });
    db.wish_audience.push({ wish_id, person_id: to });
    db.list_shares.push({ list_id: listOf(from), person_id: to });
    db.list_link_access.push({ list_id: listOf(from), user_id: to, created_at: '' });
  }
  return db;
}

/** Which "owner>other" rows of each kind are left. */
function left(db: Db) {
  const owner = (listId: string) => db.lists.find((l) => l.id === listId)!.owner_id;
  return {
    reservations: db.reservations.map((r) => r.wish_id),
    audience: db.wish_audience.map((r) => r.wish_id),
    shares: db.list_shares.map((r) => `${owner(r.list_id)}>${r.person_id}`),
    access: db.list_link_access.map((r) => `${owner(r.list_id)}>${r.user_id}`),
  };
}

const all = PAIRS.map(([from, to]) => `${from}>${to}`);
const others = all.filter((row) => row !== 'a>b' && row !== 'b>a');

describe('the cleanups', () => {
  it.each([
    ['a', 'b'],
    ['b', 'a'],
  ])('ending the contact %s-%s removes what is between the two, and only that', (x, y) => {
    const db = everything();
    endConnection(db, x, y);
    expect(db.connections.map((c) => c.id)).toEqual(['2', '3']);
    expect(left(db)).toEqual({
      reservations: others,
      audience: others,
      shares: others,
      // Access by link is not part of being contacts.
      access: all,
    });
  });

  it('ending a contact that is not there removes nothing', () => {
    const db = everything();
    db.connections.shift();
    endConnection(db, 'a', 'b');
    expect(left(db)).toEqual({ reservations: all, audience: all, shares: all, access: all });
  });

  it.each([true, false])('a block also ends link access and reservations (contacts: %s)', (are) => {
    const db = everything();
    if (!are) db.connections.shift();
    cleanUpBlock(db, 'a', 'b');
    expect(left(db)).toMatchObject({ reservations: others, access: others });
  });
});

// The visibility checks of supabase/tests/rls_test.sql, run against the mock data. The numbers
// are the checks there. They show how the screens will behave, never that the real data is safe.
import { acceptInvite } from './acceptInvite';
import { blockPerson, fetchBlockedPeople, fetchBlocks, unblockPerson } from './blocks';
import { fetchContacts, removeContact } from './connections';
import { createInvite, fetchInvites, revokeInvite } from './invites';
import { addListItem, fetchListItems } from './listItems';
import { fetchListLinkAccess } from './listLinkAccess';
import { fetchListLink } from './listLinks';
import { fetchListOpeners } from './listOpeners';
import { addListShare, fetchListShares, removeListShare } from './listShares';
import { fetchList, fetchLists, updateListShare } from './lists';
import { addUser, emptyDb, newId, now } from './mock/db';
import { mock, resetMock } from './mock/server';
import { openListLink } from './openListLink';
import { fetchPhotoUrl, newPhotoPath, uploadPhoto } from './photos';
import { previewInvite } from './previewInvite';
import { fetchProfile, updateProfile } from './profiles';
import { regenerateListLink } from './regenerateListLink';
import { fetchMyReservations, fetchReservations, reserveWish, unreserveWish } from './reservations';
import { addWishAudience, fetchWishAudience, removeWishAudience } from './wishAudience';
import { createWish, fetchWish, fetchWishes, updateWish } from './wishes';

/** A file in the caller's own folder, as the app sends one. */
async function upload(uri: string) {
  const path = newPhotoPath(mock.userId!);
  await uploadPhoto(uri, path);
  return path;
}

// A owns the wishes. B, C and E are A's contacts, D is a stranger to A (a contact of E).
const A = 'a';
const B = 'b';
const C = 'c';
const D = 'd';
const E = 'e';

const as = (person: string) => {
  mock.userId = person;
};

async function connect(inviter: string, invited: string) {
  as(inviter);
  const { code } = await createInvite();
  as(invited);
  await acceptInvite(code);
}

/** Five people, four contacts, and A's lists and wishes, all private. */
async function world() {
  const db = emptyDb();
  addUser(db, A, 'Anna');
  addUser(db, B, 'Bo');
  addUser(db, C, 'Cleo');
  addUser(db, D, 'Dan');
  addUser(db, E, '');
  resetMock(db);
  mock.delayMs = 0;
  await connect(A, B);
  await connect(A, C);
  await connect(A, E);
  await connect(E, D);

  as(A);
  const category = (title: string) => {
    const id = newId();
    const at = new Date().toISOString();
    mock.db.lists.push({
      id,
      owner_id: A,
      is_main: false,
      title,
      share: 'private',
      created_at: at,
      updated_at: at,
    });
    return id;
  };
  const christmas = category('Christmas');
  const home = category('Home decor');
  const present = category('Present for Bo');
  const main = (await fetchLists(A))[0].id;

  const lampPhoto = await upload('file:///lamp.jpg');
  const intimatePhoto = await upload('file:///intimate.jpg');
  const unusedPhoto = await upload('file:///unused.jpg');
  const lamp = (await createWish({ title: 'Lamp', image_path: lampPhoto })).id;
  const book = (await createWish({ title: 'Book' })).id;
  const sofa = (await createWish({ title: 'Sofa' })).id;
  const gift = (await createWish({ title: 'Present' })).id;
  const intimate = (
    await createWish({ title: 'Intimate', audience: 'people', image_path: intimatePhoto })
  ).id;
  const secret = (await createWish({ title: 'Secret', audience: 'only_me' })).id;

  for (const wish_id of [lamp, book, intimate, secret]) {
    await addListItem({ list_id: christmas, wish_id });
  }
  await addListItem({ list_id: home, wish_id: lamp });
  await addListItem({ list_id: present, wish_id: gift });
  await addWishAudience({ wish_id: intimate, person_id: B });

  return {
    main,
    christmas,
    home,
    present,
    lamp,
    book,
    sofa,
    gift,
    intimate,
    secret,
    lampPhoto,
    intimatePhoto,
    unusedPhoto,
  };
}

/** "Christmas" shared with all contacts, "Home decor" with C. */
async function sharedCategories() {
  const ids = await world();
  as(A);
  await updateListShare(ids.christmas, 'contacts');
  await updateListShare(ids.home, 'people');
  await addListShare({ list_id: ids.home, person_id: C });
  return ids;
}

/** And "All" shared with all contacts. */
async function sharedAll() {
  const ids = await sharedCategories();
  as(A);
  await updateListShare(ids.main, 'contacts');
  return ids;
}

/** A category "For everyone" with Sofa, Secret and Intimate, shared by link. */
async function linked() {
  const ids = await world();
  as(A);
  const link = newId();
  mock.db.lists.push({
    ...mock.db.lists.find((l) => l.id === ids.christmas)!,
    id: link,
    title: 'For everyone',
  });
  for (const wish_id of [ids.sofa, ids.secret, ids.intimate]) {
    await addListItem({ list_id: link, wish_id });
  }
  await updateListShare(link, 'link');
  const code = (await fetchListLink(link))!.code;
  return { ...ids, link, code };
}

/** The titles of A's wishes as `person` gets them. */
async function wishesSeenBy(person: string) {
  as(person);
  return (await fetchWishes(A)).map((w) => w.title).sort();
}

/** The names of A's categories as `person` gets them ("All" has no name). */
async function listsSeenBy(person: string) {
  as(person);
  return (await fetchLists(A)).flatMap((l) => (l.title === null ? [] : [l.title])).sort();
}

const code = (value: string) => expect.objectContaining({ code: value });

describe('who sees what', () => {
  it('1: every new person has one private main list', async () => {
    await world();
    as(D);
    expect(await fetchLists(D)).toEqual([
      expect.objectContaining({ is_main: true, title: null, share: 'private' }),
    ]);
  });

  it('4-7: invites', async () => {
    await world();
    as(A);
    const invite = await createInvite();
    expect(invite.code).toMatch(/^[0-9a-f]{32}$/);
    await expect(acceptInvite(invite.code)).rejects.toEqual(code('invite_own'));
    await expect(previewInvite('nope')).resolves.toBeNull();
    await expect(acceptInvite('nope')).rejects.toEqual(code('invite_not_found'));

    as(B);
    expect(await fetchInvites()).toEqual([]);
    await revokeInvite(invite.id);
    await expect(previewInvite(invite.code)).resolves.toMatchObject({ inviter_name: 'Anna' });
    await expect(acceptInvite(invite.code)).rejects.toEqual(code('already_connected'));

    as(D);
    await acceptInvite(invite.code);
    await expect(acceptInvite(invite.code)).rejects.toEqual(code('invite_used'));
    await expect(previewInvite(invite.code)).resolves.toBeNull();

    as(A);
    const late = await createInvite();
    mock.db.invites.find((i) => i.id === late.id)!.expires_at = new Date(0).toISOString();
    as(B);
    await expect(previewInvite(late.code)).resolves.toBeNull();
    await expect(acceptInvite(late.code)).rejects.toEqual(code('invite_expired'));
  });

  it('8-9: a profile is for yourself and your contacts', async () => {
    await world();
    as(D);
    await expect(fetchProfile(A)).resolves.toBeNull();
    await expect(fetchProfile(E)).resolves.toMatchObject({ id: E });
    as(B);
    await expect(fetchProfile(C)).resolves.toBeNull();
    await updateProfile({ display_name: 'Bosse' });
    expect((await fetchContacts()).map((c) => c.person.display_name)).toEqual(['Anna']);
    await expect(fetchProfile(B)).resolves.toMatchObject({ display_name: 'Bosse' });
  });

  it('10: everything is private until shared, and a chosen wish is seen by that person', async () => {
    await world();
    expect(await wishesSeenBy(A)).toHaveLength(6);
    expect(await wishesSeenBy(B)).toEqual(['Intimate']);
    expect(await wishesSeenBy(C)).toEqual([]);
    expect(await wishesSeenBy(D)).toEqual([]);
    for (const person of [B, C, D]) {
      as(person);
      expect(await fetchLists(A)).toEqual([]);
    }
  });

  it('11: a shared category shows its wishes and its name, and nothing else', async () => {
    const { present } = await sharedCategories();
    expect(await wishesSeenBy(B)).toEqual(['Book', 'Intimate', 'Lamp']);
    expect(await listsSeenBy(B)).toEqual(['Christmas']);
    expect(await wishesSeenBy(C)).toEqual(['Book', 'Lamp']);
    expect(await listsSeenBy(C)).toEqual(['Christmas', 'Home decor']);
    expect(await wishesSeenBy(D)).toEqual([]);
    expect(await listsSeenBy(D)).toEqual([]);
    as(C);
    await expect(fetchList(present)).resolves.toBeNull();
  });

  it('12-13: "All" shows what follows the lists, and no private category or override', async () => {
    const { present, secret } = await sharedAll();
    expect(await wishesSeenBy(C)).toEqual(['Book', 'Lamp', 'Present', 'Sofa']);
    expect(await wishesSeenBy(B)).toEqual(['Book', 'Intimate', 'Lamp', 'Present', 'Sofa']);
    expect(await wishesSeenBy(E)).toEqual(['Book', 'Lamp', 'Present', 'Sofa']);
    expect(await listsSeenBy(B)).toEqual(['Christmas']);
    expect((await fetchListItems(A)).some((i) => i.list_id === present)).toBe(false);
    await expect(fetchWish(secret)).resolves.toBeNull();
  });

  it("14: a list's items show only for wishes the person may see", async () => {
    const { christmas } = await sharedCategories();
    const items = async (person: string) => {
      as(person);
      return (await fetchListItems(A)).filter((i) => i.list_id === christmas);
    };
    expect(await items(A)).toHaveLength(4);
    expect(await items(B)).toHaveLength(3);
    expect(await items(C)).toHaveLength(2);
    expect(await items(D)).toHaveLength(0);
  });

  it('15: only the owner sees and changes who is chosen, among their contacts', async () => {
    const { home, present, intimate } = await sharedCategories();
    as(B);
    expect(await fetchListShares(home)).toEqual([]);
    expect(await fetchWishAudience(intimate)).toEqual([]);
    await expect(addListShare({ list_id: present, person_id: B })).rejects.toEqual(
      code('not_allowed'),
    );
    await removeWishAudience({ wish_id: intimate, person_id: B });
    await removeListShare({ list_id: home, person_id: C });
    as(A);
    expect(await fetchWishAudience(intimate)).toHaveLength(1);
    expect(await fetchListShares(home)).toHaveLength(1);
    await expect(addListShare({ list_id: home, person_id: D })).rejects.toEqual(
      code('not_allowed'),
    );
    await expect(addWishAudience({ wish_id: intimate, person_id: D })).rejects.toEqual(
      code('not_allowed'),
    );
  });

  it("16: others cannot change or fill the owner's lists and wishes", async () => {
    const { christmas, lamp } = await sharedAll();
    as(B);
    const own = (await createWish({ title: "Bo's wish" })).id;
    await expect(updateWish(lamp, { title: 'hacked' })).rejects.toEqual(code('not_allowed'));
    await expect(updateListShare(christmas, 'public')).rejects.toEqual(code('not_allowed'));
    await expect(addListItem({ list_id: christmas, wish_id: own })).rejects.toEqual(
      code('owner_mismatch'),
    );
    await expect(addListItem({ list_id: christmas, wish_id: lamp })).rejects.toEqual(
      code('not_allowed'),
    );
  });

  it('takes the same wish into a category once, however often it is sent', async () => {
    const { christmas, lamp } = await sharedAll();
    as(A);
    await addListItem({ list_id: christmas, wish_id: lamp });

    const items = (await fetchListItems(A)).filter((item) => item.wish_id === lamp);
    expect(items.filter((item) => item.list_id === christmas)).toHaveLength(1);
  });

  it('17: "All" holds no items, and a photo must be in the owner\'s folder', async () => {
    const { main, sofa } = await world();
    as(A);
    await expect(addListItem({ list_id: main, wish_id: sofa })).rejects.toEqual(
      code('main_list_has_no_items'),
    );
    await expect(updateWish(sofa, { image_path: `${B}/x.jpg` })).rejects.toEqual(
      code('image_path_not_owned'),
    );
    await expect(createWish({ title: 'x', image_path: `${B}/x.jpg` })).rejects.toEqual(
      code('image_path_not_owned'),
    );
  });
});

describe('reservations', () => {
  async function reserved() {
    const ids = await sharedAll();
    as(C);
    await reserveWish(ids.lamp);
    as(B);
    await reserveWish(ids.book);
    await reserveWish(ids.intimate);
    return ids;
  }

  it('18: others see a reservation exactly when they can see the wish', async () => {
    await reserved();
    as(B);
    expect(await fetchReservations(A)).toHaveLength(3);
    as(C);
    expect(await fetchReservations(A)).toHaveLength(2);
    as(D);
    expect(await fetchReservations(A)).toEqual([]);
  });

  it('19: the owner gets no reservation, from any function', async () => {
    await reserved();
    as(A);
    expect(await fetchReservations(A)).toEqual([]);
    expect(await fetchMyReservations()).toEqual([]);
  });

  it("19: a reservation changes nothing in what the owner's functions return", async () => {
    const ids = await sharedAll();
    const everything = async () => {
      as(A);
      return JSON.stringify([
        await fetchWishes(A),
        await fetchLists(A),
        await fetchListItems(A),
        await fetchReservations(A),
        await fetchContacts(),
      ]);
    };
    const before = await everything();
    as(B);
    await reserveWish(ids.book);
    expect(await everything()).toBe(before);
  });

  it('20: the owner is refused the same way whether the wish is taken or not', async () => {
    const { lamp, sofa } = await reserved();
    as(A);
    await expect(reserveWish(lamp)).rejects.toEqual(code('not_allowed'));
    await expect(reserveWish(sofa)).rejects.toEqual(code('not_allowed'));
    await unreserveWish(lamp);
    as(C);
    expect((await fetchReservations(A)).map((r) => r.wish_id)).toContain(lamp);
  });

  it('21: only a wish you see can be reserved, once, and only the reserver removes it', async () => {
    const { book, secret, intimate } = await reserved();
    as(C);
    await expect(reserveWish(secret)).rejects.toEqual(code('not_allowed'));
    await expect(reserveWish(intimate)).rejects.toEqual(code('not_allowed'));
    await expect(reserveWish(book)).rejects.toEqual(code('already_reserved'));
    await unreserveWish(book);
    as(B);
    expect((await fetchMyReservations()).map((r) => r.wish.title).sort()).toEqual([
      'Book',
      'Intimate',
    ]);
    await unreserveWish(book);
    expect(await fetchMyReservations()).toHaveLength(1);
  });

  it('22: a stranger reserves nothing', async () => {
    const { sofa } = await sharedAll();
    as(D);
    await expect(reserveWish(sofa)).rejects.toEqual(code('not_allowed'));
  });

  it('"Undo" removes your reservation on the wish named, and no other', async () => {
    const { lamp, book, intimate } = await reserved();
    as(B);
    await unreserveWish(book);
    expect((await fetchMyReservations()).map((r) => r.wish_id)).toEqual([intimate]);
    expect((await fetchReservations(A)).map((r) => r.wish_id).sort()).toEqual(
      [lamp, intimate].sort(),
    );
  });

  it('answers nothing about your own wishes, also with a row written past the API', async () => {
    const { lamp } = await sharedAll();
    mock.db.reservations.push({ wish_id: lamp, reserved_by: A, created_at: now() });
    as(A);
    expect(await fetchReservations(A)).toEqual([]);
  });

  it('who reserved still reads their own row and undoes it when the share is taken back', async () => {
    const { main, sofa } = await sharedAll();
    as(C);
    await reserveWish(sofa);
    as(A);
    await updateListShare(main, 'private');
    as(B);
    expect(await fetchReservations(A)).toEqual([]);
    as(C);
    expect((await fetchReservations(A)).map((r) => r.wish_id)).toEqual([sofa]);
    await unreserveWish(sofa);
    expect(await fetchReservations(A)).toEqual([]);
  });

  it('a share taken back hides the reservation from its maker until it returns', async () => {
    const { main, sofa } = await sharedAll();
    as(C);
    await reserveWish(sofa);
    as(A);
    await updateListShare(main, 'private');
    as(C);
    expect(await fetchMyReservations()).toEqual([]);
    as(A);
    await updateListShare(main, 'contacts');
    as(C);
    expect(await fetchMyReservations()).toHaveLength(1);
  });
});

describe('photos, contacts and blocks', () => {
  it('23: a photo is readable by exactly those who see its wish', async () => {
    const { lampPhoto, intimatePhoto, unusedPhoto } = await sharedCategories();
    const url = async (person: string, path: string) => {
      as(person);
      return fetchPhotoUrl(path);
    };
    expect(await url(A, unusedPhoto)).toBe('file:///unused.jpg');
    expect(await url(B, intimatePhoto)).toBe('file:///intimate.jpg');
    expect(await url(B, unusedPhoto)).toBeNull();
    expect(await url(C, lampPhoto)).toBe('file:///lamp.jpg');
    expect(await url(C, intimatePhoto)).toBeNull();
    expect(await url(D, lampPhoto)).toBeNull();
  });

  it('24-25: ending a contact hides everything and removes what was between the two', async () => {
    const { lamp, book, intimate, home, lampPhoto } = await sharedAll();
    as(C);
    await reserveWish(lamp);
    as(B);
    await reserveWish(book);
    as(C);
    await removeContact(A);
    expect(await wishesSeenBy(C)).toEqual([]);
    expect(await listsSeenBy(C)).toEqual([]);
    await expect(fetchPhotoUrl(lampPhoto)).resolves.toBeNull();
    expect(mock.db.reservations.map((r) => r.wish_id)).toEqual([book]);
    expect(mock.db.list_shares).toEqual([]);

    // Even a choice left behind shows nothing without the connection.
    mock.db.wish_audience.push({ wish_id: intimate, person_id: C });
    mock.db.list_shares.push({ list_id: home, person_id: C });
    expect(await wishesSeenBy(C)).toEqual([]);
    expect(await listsSeenBy(C)).toEqual([]);
  });

  it('33: a block hides two people in every way, and lifting it brings nothing back', async () => {
    const { link, code: linkCode, sofa, christmas } = await linked();
    // Public, as after check 31: a list that needs no contact and no link.
    await updateListShare(christmas, 'public');
    as(D);
    await openListLink(linkCode);
    await reserveWish(sofa);
    const fromD = await createInvite();
    as(A);
    await blockPerson(D);
    await blockPerson(E);
    await expect(previewInvite(fromD.code)).resolves.toBeNull();
    await expect(acceptInvite(fromD.code)).rejects.toEqual(code('invite_not_found'));
    expect((await fetchBlocks()).map((b) => b.blocked_id)).toEqual([D, E]);
    expect(mock.db.reservations).toEqual([]);
    expect(await fetchListLinkAccess(link)).toEqual([]);

    as(D);
    expect(await wishesSeenBy(D)).toEqual([]);
    expect(await listsSeenBy(D)).toEqual([]);
    await expect(fetchProfile(A)).resolves.toBeNull();
    await expect(fetchBlocks()).resolves.toEqual([]);
    await expect(openListLink(linkCode)).rejects.toEqual(code('link_not_found'));
    as(E);
    await expect(fetchContacts()).resolves.toMatchObject([{ person: { id: D } }]);

    as(A);
    await unblockPerson(E);
    as(E);
    expect(await fetchContacts()).toHaveLength(1);
  });

  it('refuses to block yourself', async () => {
    await world();
    as(A);
    await expect(blockPerson(A)).rejects.toEqual(code('invalid_input'));
  });
});

describe('shared by link', () => {
  it('26: the code is for the owner alone', async () => {
    const { link, code: linkCode } = await linked();
    expect(linkCode).toMatch(/^[0-9a-f]{32}$/);
    for (const person of [B, D]) {
      as(person);
      await expect(fetchListLink(link)).resolves.toBeNull();
    }
    as(D);
    expect(await listsSeenBy(D)).toEqual([]);
    await expect(openListLink('nope')).rejects.toEqual(code('link_not_found'));
  });

  it('27-28: a stranger with the link sees that list, its owner and no override', async () => {
    const { link, code: linkCode, sofa } = await linked();
    as(D);
    await expect(openListLink(linkCode)).resolves.toEqual({ list_id: link, owner_id: A });
    expect(await listsSeenBy(D)).toEqual(['For everyone']);
    expect(await wishesSeenBy(D)).toEqual(['Sofa']);
    await expect(fetchProfile(A)).resolves.toMatchObject({ display_name: 'Anna' });
    expect(await fetchListItems(A)).toHaveLength(1);
    await reserveWish(sofa);
    expect(await fetchListLinkAccess(link)).toHaveLength(1);

    as(A);
    expect(await fetchReservations(A)).toEqual([]);
    expect(await fetchListLinkAccess(link)).toMatchObject([{ user_id: D }]);
    as(B);
    expect(await fetchListLinkAccess(link)).toEqual([]);
  });

  it('gives the owner the name, never the birthday, of each who opened the link', async () => {
    const { link, code: linkCode, christmas } = await linked();
    mock.db.profiles.find((p) => p.id === D)!.birthday = '1985-07-30';
    // Who opened another list's link is not named under this one.
    await updateListShare(christmas, 'link');
    const otherCode = (await fetchListLink(christmas))!.code;
    as(B);
    await openListLink(otherCode);

    as(D);
    await openListLink(linkCode);

    // Dan is told nothing, not even about himself.
    await expect(fetchListOpeners(link)).resolves.toEqual([]);
    as(A);
    await expect(fetchListOpeners(link)).resolves.toEqual([{ user_id: D, display_name: 'Dan' }]);
    await blockPerson(D);
    await expect(fetchListOpeners(link)).resolves.toEqual([]);
    // A row left behind still names nobody across a block.
    mock.db.list_link_access.push({ list_id: link, user_id: D, created_at: '' });
    await expect(fetchListOpeners(link)).resolves.toEqual([]);
  });

  it('35: ending a contact ends link access, and the link still works', async () => {
    const { code: linkCode } = await linked();
    as(B);
    await openListLink(linkCode);
    as(D);
    await openListLink(linkCode);
    as(A);
    await removeContact(B);
    expect(await listsSeenBy(B)).toEqual([]);
    expect(await wishesSeenBy(B)).toEqual([]);
    expect(await listsSeenBy(D)).toEqual(['For everyone']);
    as(B);
    await openListLink(linkCode);
    expect(await listsSeenBy(B)).toEqual(['For everyone']);
  });

  it('37: a person reads the name, never the birthday, of those they have blocked', async () => {
    await linked();
    mock.db.profiles.find((p) => p.id === D)!.birthday = '1985-07-30';
    as(A);
    await blockPerson(D);
    await blockPerson(B);
    await expect(fetchBlockedPeople()).resolves.toEqual([
      { user_id: B, display_name: 'Bo' },
      { user_id: D, display_name: 'Dan' },
    ]);
    for (const person of [B, C, D]) {
      as(person);
      await expect(fetchBlockedPeople()).resolves.toEqual([]);
    }
  });

  it('29: a new link shuts out everyone who came through the old one', async () => {
    const { link, code: linkCode } = await linked();
    as(D);
    await openListLink(linkCode);
    as(B);
    await expect(regenerateListLink(link)).rejects.toEqual(code('not_allowed'));
    as(A);
    const next = await regenerateListLink(link);
    expect(next).not.toBe(linkCode);
    as(D);
    expect(await listsSeenBy(D)).toEqual([]);
    await expect(openListLink(linkCode)).rejects.toEqual(code('link_not_found'));
    await openListLink(next);
    expect(await listsSeenBy(D)).toEqual(['For everyone']);
  });

  it('30: leaving "link" drops the code and the access', async () => {
    const { link, code: linkCode } = await linked();
    as(D);
    await openListLink(linkCode);
    as(A);
    await updateListShare(link, 'private');
    await expect(fetchListLink(link)).resolves.toBeNull();
    await expect(regenerateListLink(link)).rejects.toEqual(code('list_not_shared_by_link'));
    as(D);
    expect(await listsSeenBy(D)).toEqual([]);
    await expect(openListLink(linkCode)).rejects.toEqual(code('link_not_found'));
    expect(mock.db.list_link_access).toEqual([]);
  });

  it('31: a public list is seen by anyone signed in, and only its wishes', async () => {
    const { christmas } = await world();
    as(A);
    await updateListShare(christmas, 'public');
    expect(await wishesSeenBy(D)).toEqual(['Book', 'Lamp']);
    expect(await listsSeenBy(D)).toEqual(['Christmas']);
  });
});

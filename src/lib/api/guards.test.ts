// The conditions that the ported checks in sharing.test.ts do not reach: the second half of a
// match, what a change must leave alone, and each limit at its edge.
import {
  IMAGE_PATH_MAX_LENGTH,
  DISPLAY_NAME_MAX_LENGTH,
  STORE_NAME_MAX_LENGTH,
  WISH_NOTE_MAX_LENGTH,
  WISH_URL_MAX_LENGTH,
} from '@/lib/constants';

import { acceptInvite } from './acceptInvite';
import { blockPerson, fetchBlocks, unblockPerson } from './blocks';
import { fetchContacts } from './connections';
import { createInvite, fetchInvites } from './invites';
import { fetchListItems } from './listItems';
import { fetchListLinkAccess } from './listLinkAccess';
import { fetchListLink } from './listLinks';
import { addListShare, fetchListShares, fetchMyListShares, removeListShare } from './listShares';
import { fetchLists, updateListShare } from './lists';
import { emptyDb } from './mock/db';
import { canSeeProfile, canViewList, canViewWish } from './mock/rules';
import { PEOPLE, SEED_CODES } from './mock/seed';
import { mock, request, resetMock } from './mock/server';
import { openListLink } from './openListLink';
import { fetchProfile, updateProfile } from './profiles';
import { regenerateListLink } from './regenerateListLink';
import { fetchReservations, reserveWish } from './reservations';
import { setSessionUserId } from './session';
import {
  addWishAudience,
  fetchMyWishAudiences,
  fetchWishAudience,
  removeWishAudience,
} from './wishAudience';
import { createWish, fetchWishes, updateWish } from './wishes';
import { SharingChangedError } from './errors';

const { owner, contact, otherContact, stranger } = PEOPLE;

const as = (person: { id: string }) => {
  mock.userId = person.id;
};
const code = (value: string) => expect.objectContaining({ code: value });
const list = (title: string) => mock.db.lists.find((l) => l.title === title)!;
const wish = (title: string) => mock.db.wishes.find((w) => w.title === title)!;
const titles = async () => (await fetchWishes(owner.id)).map((w) => w.title).sort();
const names = async () => (await fetchLists(owner.id)).flatMap((l) => l.title ?? []).sort();

beforeEach(() => {
  resetMock();
  mock.delayMs = 0;
});

describe('a choice reaches only what it was made for', () => {
  it('a person chosen for one list does not see the other lists for chosen people', async () => {
    await updateListShare(list('Present for Bo').id, 'people');
    as(otherContact);
    expect(await names()).toEqual(['Christmas', 'Home decor']);
  });

  it('a person chosen for one wish does not see the other chosen wishes', async () => {
    await updateWish(wish('Sofa').id, { audience: 'people' });
    await addWishAudience({ wish_id: wish('Sofa').id, person_id: otherContact.id });
    as(contact);
    expect(await titles()).not.toContain('Sofa');
  });

  it('a link opens its own list, for the one who opened it', async () => {
    await updateListShare(list('Present for Bo').id, 'link');
    as(stranger);
    await openListLink(SEED_CODES.birthdayLink);
    expect(await names()).toEqual(['Birthday']);
    as(contact);
    expect(await names()).toEqual(['Christmas']);
  });

  it('a new link for one list leaves who opened another', async () => {
    await updateListShare(list('Present for Bo').id, 'link');
    const other = (await fetchListLink(list('Present for Bo').id))!.code;
    as(stranger);
    await openListLink(SEED_CODES.birthdayLink);
    await openListLink(other);
    as(owner);
    await regenerateListLink(list('Present for Bo').id);
    as(stranger);
    expect(await names()).toEqual(['Birthday']);
  });

  it('taking back one chosen person leaves the others', async () => {
    const home = list('Home decor').id;
    const headphones = wish('Headphones').id;
    await addListShare({ list_id: home, person_id: contact.id });
    await addWishAudience({ wish_id: headphones, person_id: otherContact.id });
    await removeListShare({ list_id: home, person_id: contact.id });
    await removeWishAudience({ wish_id: headphones, person_id: otherContact.id });
    expect(await fetchListShares(home)).toEqual([{ list_id: home, person_id: otherContact.id }]);
    expect(await fetchWishAudience(headphones)).toEqual([
      { wish_id: headphones, person_id: contact.id },
    ]);
  });

  it("another person cannot choose who sees the owner's list or wish", async () => {
    as(contact);
    // Their own contact, so only the ownership can refuse it.
    const person_id = owner.id;
    await expect(addListShare({ list_id: list('Home decor').id, person_id })).rejects.toEqual(
      code('not_allowed'),
    );
    await expect(addWishAudience({ wish_id: wish('Headphones').id, person_id })).rejects.toEqual(
      code('not_allowed'),
    );
  });

  it('the same choice cannot be made twice', async () => {
    await expect(
      addListShare({ list_id: list('Home decor').id, person_id: otherContact.id }),
    ).rejects.toEqual(code('unknown'));
    await expect(
      addWishAudience({ wish_id: wish('Headphones').id, person_id: contact.id }),
    ).rejects.toEqual(code('unknown'));
  });
});

describe('a block', () => {
  it('hides only the two from each other', async () => {
    await blockPerson(stranger.id);
    expect(await fetchContacts()).toHaveLength(2);
    expect(await fetchWishes(contact.id)).toHaveLength(2);
    as(contact);
    expect(await titles()).toContain('Cookbook');
    await expect(fetchProfile(owner.id)).resolves.not.toBeNull();
  });

  // Nothing makes such rows; the checks are a second layer behind the cleanup.
  it('shows nothing even where a contact and a choice were left behind', async () => {
    mock.db.blocks.push({ blocker_id: owner.id, blocked_id: contact.id, created_at: '' });
    expect((await fetchContacts()).map((c) => c.person.display_name)).toEqual(['Cleo']);
    as(contact);
    expect(await titles()).toEqual([]);
    await expect(fetchProfile(owner.id)).resolves.toBeNull();
  });

  it('is lifted one at a time, and only by who made it', async () => {
    await blockPerson(stranger.id);
    await blockPerson(contact.id);
    as(otherContact);
    await unblockPerson(stranger.id);
    as(owner);
    await unblockPerson(contact.id);
    expect((await fetchBlocks()).map((b) => b.blocked_id)).toEqual([stranger.id]);
  });

  it('cannot be made twice, or of nobody', async () => {
    await blockPerson(stranger.id);
    await expect(blockPerson(stranger.id)).rejects.toEqual(code('unknown'));
    await expect(blockPerson('nobody')).rejects.toEqual(code('unknown'));
  });
});

describe('links, reservations and lists', () => {
  it('the owner opening their own link, or anyone twice, adds no one', async () => {
    const birthday = list('Birthday').id;
    await openListLink(SEED_CODES.birthdayLink);
    expect(await fetchListLinkAccess(birthday)).toEqual([]);
    as(stranger);
    await openListLink(SEED_CODES.birthdayLink);
    await openListLink(SEED_CODES.birthdayLink);
    expect(await fetchListLinkAccess(birthday)).toHaveLength(1);
  });

  it('sharing by link again keeps the code and who opened it', async () => {
    const birthday = list('Birthday').id;
    as(stranger);
    await openListLink(SEED_CODES.birthdayLink);
    as(owner);
    await updateListShare(birthday, 'link');
    await expect(fetchListLink(birthday)).resolves.toMatchObject({
      code: SEED_CODES.birthdayLink,
    });
    expect(mock.db.list_links).toHaveLength(1);
    expect(await fetchListLinkAccess(birthday)).toHaveLength(1);
  });

  it('only a change to "link" makes a code, and only a change from it drops one', async () => {
    const forBo = list('Present for Bo').id;
    await updateListShare(forBo, 'contacts');
    await expect(fetchListLink(forBo)).resolves.toBeNull();
    // Planted: a change between two other kinds must not clean up anything.
    mock.db.list_link_access.push({ list_id: forBo, user_id: stranger.id, created_at: '' });
    await updateListShare(forBo, 'private');
    expect(mock.db.list_link_access).toHaveLength(1);
  });

  it('a code opens nothing once the list is not shared by link', async () => {
    // Planted past the cleanup, as the function checks the list itself.
    list('Birthday').share = 'private';
    as(stranger);
    await expect(openListLink(SEED_CODES.birthdayLink)).rejects.toEqual(code('link_not_found'));
  });

  it('a wish or list that does not exist is nobody’s to see or reserve', async () => {
    expect(canViewWish(mock.db, owner.id, 'gone')).toBe(false);
    expect(canViewList(mock.db, owner.id, 'gone')).toBe(false);
    await expect(reserveWish('gone')).rejects.toEqual(code('not_allowed'));
  });

  it('you see your own profile whatever else there is', () => {
    expect(canSeeProfile(emptyDb(), 'me', 'me')).toBe(true);
  });

  it('a reservation stays readable to its maker after the share is taken back', async () => {
    as(otherContact);
    await reserveWish(wish('Ceramic vase').id);
    as(owner);
    await updateListShare(list('Home decor').id, 'private');
    as(otherContact);
    expect((await fetchReservations(owner.id)).map((r) => r.reserved_by)).toContain(
      otherContact.id,
    );
  });

  it('"All" comes first', async () => {
    expect((await fetchLists(owner.id))[0].is_main).toBe(true);
  });

  it("gives the items of the asked person's lists only, and every one to their owner", async () => {
    expect(await fetchListItems(contact.id)).toEqual([]);
    const mine = (await fetchListItems(owner.id)).length;
    // Planted: the policy lets the owner of the list see the row whatever it points at.
    mock.db.list_items.push({
      list_id: list('Christmas').id,
      wish_id: 'gone',
      created_at: '',
    });
    expect(await fetchListItems(owner.id)).toHaveLength(mine + 1);
  });

  it('an accepted invite is no longer open', async () => {
    as(stranger);
    await acceptInvite(SEED_CODES.inviteFromOwner);
    as(owner);
    expect(await fetchInvites()).toEqual([]);
    await createInvite();
    expect(await fetchInvites()).toHaveLength(1);
  });
});

describe('limits and the session', () => {
  const rejected = code('invalid_input');

  it.each([
    ['url', (n: number) => `https://${'x'.repeat(n - 8)}`, WISH_URL_MAX_LENGTH],
    ['store_name', (n: number) => 'x'.repeat(n), STORE_NAME_MAX_LENGTH],
    ['note', (n: number) => '🎁'.repeat(n), WISH_NOTE_MAX_LENGTH],
    ['image_path', (n: number) => `${owner.id}/`.padEnd(n, 'x'), IMAGE_PATH_MAX_LENGTH],
  ])('takes %s at its longest and no longer', async (field, make, max) => {
    await expect(createWish({ title: 't', [field]: make(max) })).resolves.toBeTruthy();
    await expect(createWish({ title: 't', [field]: make(max + 1) })).rejects.toEqual(rejected);
  });

  it('takes a name at its longest and a real date', async () => {
    const name = 'x'.repeat(DISPLAY_NAME_MAX_LENGTH);
    await expect(updateProfile({ display_name: name })).resolves.toBeTruthy();
    await expect(updateProfile({ display_name: `${name}x` })).rejects.toEqual(rejected);
    await expect(updateProfile({ birthday: '1990-02-30' })).rejects.toEqual(rejected);
  });

  it.each(['', '   ', '\t', '\u200B', 'anna@example.com'])(
    'refuses %j as a name',
    async (display_name) => {
      await expect(updateProfile({ display_name })).rejects.toEqual(rejected);
    },
  );

  it('knows only the kinds of sharing and audience there are', async () => {
    const sofa = wish('Sofa').id;
    await expect(updateListShare(list('Christmas').id, 'everyone' as never)).rejects.toEqual(
      rejected,
    );
    await expect(updateWish(sofa, { audience: 'all' as never })).rejects.toEqual(rejected);
  });

  it('writes a wish only when all it requires of it still holds', async () => {
    const { id, updated_at, audience } = wish('Sofa');
    const other: typeof audience = audience === 'lists' ? 'only_me' : 'lists';
    for (const was of [{ audience: other }, { updated_at: 'then' }]) {
      const written = updateWish(id, { title: 'Couch' }, was);
      await expect(written).rejects.toBeInstanceOf(SharingChangedError);
    }
    await updateWish(id, { title: 'Couch' }, { audience, updated_at });
    expect(wish('Couch').id).toBe(id);
  });

  it('answers nothing when no one is signed in', async () => {
    mock.userId = null;
    await expect(request(() => 'data')).rejects.toEqual(code('not_signed_in'));
  });

  it('cannot sign anyone in outside a development build', () => {
    Object.assign(globalThis, { __DEV__: false });
    try {
      expect(() => setSessionUserId(stranger.id)).toThrow('only mock data');
    } finally {
      Object.assign(globalThis, { __DEV__: true });
    }
  });
});

describe('everything I have chosen, read in one go', () => {
  it('gives the owner the chosen people of all their lists and wishes', async () => {
    expect(await fetchMyListShares()).toEqual(mock.db.list_shares);
    expect(await fetchMyWishAudiences()).toEqual(mock.db.wish_audience);
  });

  it.each([PEOPLE.contact, PEOPLE.otherContact, PEOPLE.stranger])(
    'gives $name nothing of what Anna chose',
    async (person) => {
      mock.userId = person.id;

      expect(await fetchMyListShares()).toEqual([]);
      expect(await fetchMyWishAudiences()).toEqual([]);
    },
  );
});

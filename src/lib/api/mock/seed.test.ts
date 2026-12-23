import { fetchContacts } from '../connections';
import { fetchLists } from '../lists';
import { openListLink } from '../openListLink';
import { previewInvite } from '../previewInvite';
import { fetchMyReservations, fetchReservations } from '../reservations';
import { fetchWishes } from '../wishes';
import { PEOPLE, SEED_CODES } from './seed';
import { mock, resetMock } from './server';

const { owner, contact, otherContact, stranger } = PEOPLE;

/** Everything `viewer` gets of the owner's: wish titles, category names, reservation count. */
async function seenBy(viewer: { id: string }) {
  mock.userId = viewer.id;
  return {
    wishes: (await fetchWishes(owner.id)).map((w) => w.title).sort(),
    lists: (await fetchLists(owner.id)).flatMap((l) => (l.title ? [l.title] : [])).sort(),
    reservations: (await fetchReservations(owner.id)).length,
  };
}

describe('the made-up people', () => {
  beforeEach(() => {
    resetMock();
    mock.delayMs = 0;
  });

  it('starts as the owner, who sees every wish and no reservation', async () => {
    expect(mock.userId).toBe(owner.id);
    expect(await seenBy(owner)).toEqual({
      wishes: [
        'Ceramic vase',
        'Coffee grinder',
        'Cookbook',
        'Headphones',
        'Journal',
        'Reading lamp',
        'Sofa',
        'Wool socks',
      ],
      lists: ['Birthday', 'Christmas', 'Home decor', 'Present for Bo'],
      reservations: 0,
    });
  });

  it('shows each contact their own share', async () => {
    expect(await seenBy(contact)).toEqual({
      wishes: ['Cookbook', 'Headphones', 'Reading lamp'],
      lists: ['Christmas'],
      reservations: 1,
    });
    expect(await seenBy(otherContact)).toEqual({
      wishes: ['Ceramic vase', 'Cookbook', 'Reading lamp'],
      lists: ['Christmas', 'Home decor'],
      reservations: 1,
    });
  });

  it('shows the stranger nothing until they open the link, then that list alone', async () => {
    expect(await seenBy(stranger)).toEqual({ wishes: [], lists: [], reservations: 0 });
    await openListLink(SEED_CODES.birthdayLink);
    expect(await seenBy(stranger)).toEqual({
      wishes: ['Coffee grinder'],
      lists: ['Birthday'],
      reservations: 0,
    });
  });

  it('gives the owner contacts, their wishes, a purchase and invites to try', async () => {
    expect((await fetchContacts()).map((c) => c.person.display_name)).toEqual(['Bo', 'Cleo']);
    expect((await fetchWishes(contact.id)).map((w) => w.title)).toContain('Running shoes');
    expect((await fetchWishes(otherContact.id)).map((w) => w.title)).toEqual(['Watering can']);
    expect((await fetchMyReservations()).map((r) => r.wish.title)).toEqual(['Board game']);
    await expect(previewInvite(SEED_CODES.inviteFromStranger)).resolves.toMatchObject({
      inviter_name: 'Dan',
    });
  });
});

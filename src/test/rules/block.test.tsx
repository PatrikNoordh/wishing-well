// A block, seen from both sides: the blocked person finds nothing and is told nothing, and
// "Unblock" brings nothing back.
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { screen } from 'expo-router/testing-library';

import { AppProviders } from '@/components/AppProviders';
import { useBlockPerson } from '@/hooks/useBlocks';
import { useContacts } from '@/hooks/useContacts';
import { useListItems } from '@/hooks/useListItems';
import { useLists } from '@/hooks/useLists';
import { useProfile } from '@/hooks/useProfile';
import { useMyReservations, useReservations } from '@/hooks/useReservations';
import { useWishes } from '@/hooks/useWishes';
import { blockPerson, unblockPerson } from '@/lib/api/blocks';
import { ApiError } from '@/lib/api/errors';
import { PEOPLE, SEED_CODES } from '@/lib/api/mock/seed';
import { mock } from '@/lib/api/mock/server';
import { openListLink } from '@/lib/api/openListLink';
import * as connectionsApi from '@/lib/api/connections';
import * as listItemsApi from '@/lib/api/listItems';
import * as listsApi from '@/lib/api/lists';
import * as profilesApi from '@/lib/api/profiles';
import * as reservationsApi from '@/lib/api/reservations';
import * as wishesApi from '@/lib/api/wishes';
import { i18n } from '@/lib/i18n';

import { canStopAnswering } from '../helpers/neverAnswered';
import { openAs, words } from '../helpers/screenQueries';
import { freshApp } from '../helpers/setupScreens';
import { holdNextRead } from '../helpers/slowReads';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({ getPendingResultAsync: jest.fn(async () => null) }));

const { owner, contact, otherContact, stranger } = PEOPLE;

/** As the person of the mock: what another phone does. */
async function as<T>(person: { id: string }, work: () => Promise<T>): Promise<T> {
  const before = mock.userId;
  mock.userId = person.id;
  try {
    return await work();
  } finally {
    mock.userId = before;
  }
}

const settle = () => act(() => jest.advanceTimersByTimeAsync(1500));
const open = async (person: { id: string }, url: string) => {
  await openAs(person, url);
  await settle();
};

const anna = /Anna|Reading lamp|Cookbook|Coffee grinder|Headphones|Ceramic/;

beforeAll(() => i18n.changeLanguage('en'));
beforeEach(freshApp);
afterEach(() => jest.restoreAllMocks());

describe.each([
  ['Bo, a contact', contact],
  ['Cleo, a contact', otherContact],
  ['Dan, who came by link', stranger],
])('%s, once Anna has blocked them', (_name, them) => {
  beforeEach(async () => {
    // Everyone had opened the link before.
    await as(them, () => openListLink(SEED_CODES.birthdayLink));
    await as(owner, () => blockPerson(them.id));
  });

  it.each([
    ["Anna's page", `/person/${owner.id}`, 'This person cannot be shown.'],
    [
      "Anna's list link",
      `/l/${SEED_CODES.birthdayLink}`,
      'This link no longer works. Ask for a new one.',
    ],
    [
      "Anna's invite",
      `/invite/${SEED_CODES.inviteFromOwner}`,
      'This invite no longer works. Ask for a new one.',
    ],
  ])('gets the ordinary words on %s', async (_screen, url, text) => {
    await open(them, url);

    expect(screen.getByText(text)).toBeOnTheScreen();
    // The list link let nobody in: the words alone would be the same.
    expect(mock.db.list_link_access.filter((row) => row.user_id === them.id)).toEqual([]);
    expect(words()).not.toMatch(anna);
    expect(words()).not.toMatch(/block/i);
  });

  it.each(['/people', '/reserved'])('finds nothing of Anna on %s', async (url) => {
    await open(them, url);

    expect(words()).not.toMatch(anna);
    expect(words()).not.toMatch(/block/i);
  });

  it("is gone from Anna's People", async () => {
    await open(owner, '/people');

    const name = mock.db.profiles.find((p) => p.id === them.id)!.display_name;
    expect(screen.queryByRole('button', { name: new RegExp(`^${name}`) })).toBeNull();
  });
});

describe('after "Unblock"', () => {
  const between = (a: string, b: string) => {
    const ownerOfWish = (id: string) => mock.db.wishes.find((w) => w.id === id)!.owner_id;
    const ownerOfList = (id: string) => mock.db.lists.find((l) => l.id === id)!.owner_id;
    const pair = (x: string, y: string) => (x === a && y === b) || (x === b && y === a);
    return [
      ...mock.db.connections.filter((c) => pair(c.user_a, c.user_b)),
      ...mock.db.list_link_access.filter((r) => pair(r.user_id, ownerOfList(r.list_id))),
      ...mock.db.reservations.filter((r) => pair(r.reserved_by, ownerOfWish(r.wish_id))),
      ...mock.db.list_shares.filter((r) => pair(r.person_id, ownerOfList(r.list_id))),
      ...mock.db.wish_audience.filter((r) => pair(r.person_id, ownerOfWish(r.wish_id))),
    ];
  };

  it.each([
    ['Bo', contact],
    ['Cleo', otherContact],
  ])('nothing Anna and %s had between them is back', async (_name, them) => {
    await as(them, () => openListLink(SEED_CODES.birthdayLink));
    expect(between(owner.id, them.id).length).toBeGreaterThan(2);
    await as(owner, () => blockPerson(them.id));
    await as(owner, () => unblockPerson(them.id));

    expect(between(owner.id, them.id)).toEqual([]);
    await open(them, `/person/${owner.id}`);
    expect(screen.getByText('This person cannot be shown.')).toBeOnTheScreen();
  });
});

describe('what is cached about a person when I block them', () => {
  // Also when these cases run alone, with no screen before them to turn the fake timers on.
  beforeEach(() => jest.useFakeTimers());

  it('is gone at once, not shown until the new reads land', async () => {
    mock.userId = owner.id;
    const stops = [
      canStopAnswering(profilesApi, 'fetchProfile'),
      canStopAnswering(listsApi, 'fetchLists'),
      canStopAnswering(wishesApi, 'fetchWishes'),
      canStopAnswering(listItemsApi, 'fetchListItems'),
      canStopAnswering(reservationsApi, 'fetchReservations'),
    ];
    const { result } = await renderHook(
      () => ({
        profile: useProfile(contact.id),
        lists: useLists(contact.id),
        wishes: useWishes(contact.id),
        items: useListItems(contact.id),
        reservations: useReservations(contact.id),
        block: useBlockPerson(),
      }),
      { wrapper: AppProviders },
    );
    const held = () => {
      const { profile, lists, wishes, items, reservations } = result.current;
      return [profile, lists, wishes, items, reservations].map((read) => read.data);
    };
    await waitFor(() => expect(held()).not.toContain(undefined));
    stops.forEach((stop) => stop());

    await act(() => result.current.block.mutateAsync(contact.id));
    await settle();

    expect(held()).toEqual([undefined, undefined, undefined, undefined, undefined]);
  });

  it('is not put back by a read that was on its way', async () => {
    mock.userId = owner.id;
    const read = holdNextRead(wishesApi, 'fetchWishes');
    const { result } = await renderHook(
      () => ({ wishes: useWishes(contact.id), block: useBlockPerson() }),
      { wrapper: AppProviders },
    );
    await act(async () => read.arrive());
    await waitFor(() => expect(result.current.wishes.data).toHaveLength(2));
    // Answered before the block, and delivered after it.
    read.holdAgain();
    await act(async () => {
      void result.current.wishes.refetch();
      read.answer();
    });
    read.fail(new ApiError('network'));

    await act(() => result.current.block.mutateAsync(contact.id));
    await act(async () => read.arrive());
    await settle();

    expect(result.current.wishes.data).toBeUndefined();
  });

  it('drops my contacts and my reservations, where their name and wish are', async () => {
    mock.userId = owner.id;
    const stopContacts = canStopAnswering(connectionsApi, 'fetchContacts');
    const stopMine = canStopAnswering(reservationsApi, 'fetchMyReservations');
    const { result } = await renderHook(
      () => ({ contacts: useContacts(), mine: useMyReservations(), block: useBlockPerson() }),
      { wrapper: AppProviders },
    );
    await waitFor(() => expect(result.current.contacts.data).toHaveLength(2));
    await waitFor(() => expect(result.current.mine.data).toHaveLength(1));
    stopContacts();
    stopMine();

    await act(() => result.current.block.mutateAsync(contact.id));
    await settle();

    expect(result.current.contacts.data).toBeUndefined();
    expect(result.current.mine.data).toBeUndefined();
  });
});

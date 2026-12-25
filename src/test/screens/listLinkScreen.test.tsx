// A list opened by its link, by a stranger, a contact and the owner.
import { act, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { screen } from 'expo-router/testing-library';

import * as listsApi from '@/lib/api/lists';
import { PEOPLE, SEED_CODES } from '@/lib/api/mock/seed';
import { mock } from '@/lib/api/mock/server';
import * as reservations from '@/lib/api/reservations';
import { i18n } from '@/lib/i18n';

import { openAs, reserveButton, words } from '../helpers/screenQueries';
import { freshApp, press } from '../helpers/setupScreens';
import { holdNextRead } from '../helpers/slowReads';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({
  getPendingResultAsync: jest.fn(async () => null),
  requestCameraPermissionsAsync: jest.fn(async () => ({ granted: true })),
  launchCameraAsync: jest.fn(async () => ({
    canceled: false,
    assets: [{ uri: 'file:///camera.jpg', width: 40, height: 30 }],
  })),
}));
jest.mock('@/lib/preparePhoto', () => ({ preparePhoto: jest.fn(async () => 'file:///small.jpg') }));

const { owner, contact, stranger } = PEOPLE;

beforeAll(() => i18n.changeLanguage('en'));
beforeEach(freshApp);
afterEach(() => jest.restoreAllMocks());

describe('a list link', () => {
  const link = `/l/${SEED_CODES.birthdayLink}`;

  it('shows that list and nothing else to a stranger', async () => {
    await openAs(stranger, link);

    expect(await screen.findByText('Coffee grinder')).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Anna' })).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Birthday' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'All I can see' })).toBeNull();
    expect(words()).not.toMatch(/Cookbook|Christmas|Home decor|Invite/);
    await waitFor(() => expect(reserveButton('Coffee grinder')).toBeEnabled());
  });

  it('says nothing is on an empty list, and not where other wishes would show up', async () => {
    mock.db.list_items = [];
    await openAs(stranger, link);

    expect(await screen.findByText('Nothing here yet.')).toBeOnTheScreen();
    expect(screen.queryByText(/shows up here/)).toBeNull();
  });

  it('shows only that list to a contact who sees more', async () => {
    await openAs(contact, `/person/${owner.id}`);
    await screen.findByText('Cookbook');

    await act(() =>
      router.replace({ pathname: '/l/[code]', params: { code: SEED_CODES.birthdayLink } }),
    );

    expect(await screen.findByText('Coffee grinder')).toBeOnTheScreen();
    expect(screen.queryByText('Cookbook')).toBeNull();
  });

  it.each([
    ['a code nobody has', `/l/${'0'.repeat(32)}`],
    ['no code at all', '/l/nonsense'],
  ])('says the link no longer works for %s', async (_name, url) => {
    await openAs(stranger, url);

    expect(
      await screen.findByText('This link no longer works. Ask for a new one.'),
    ).toBeOnTheScreen();
  });

  it('says the same when the link is replaced while the list is open', async () => {
    await openAs(stranger, link);
    await screen.findByText('Coffee grinder');
    mock.db.list_link_access.length = 0;

    await waitFor(() => expect(reserveButton('Coffee grinder')).toBeEnabled());
    await press('button', "I'll buy it: Coffee grinder");

    expect(
      await screen.findByText('This link no longer works. Ask for a new one.'),
    ).toBeOnTheScreen();
    expect(words()).not.toMatch(/Anna|Coffee/);
  });

  it('shows nothing else of theirs to a contact when the link is replaced', async () => {
    await openAs(contact, link);
    await screen.findByText('Coffee grinder');
    await waitFor(() => expect(reserveButton('Coffee grinder')).toBeEnabled());
    mock.db.list_link_access.length = 0;

    // Bo still sees Anna and what she shares with him, only not this list.
    await press('button', "I'll buy it: Coffee grinder");

    expect(
      await screen.findByText('This link no longer works. Ask for a new one.'),
    ).toBeOnTheScreen();
    expect(words()).not.toMatch(/Anna|Coffee|Cookbook|Christmas|All I can see/);
  });

  it('keeps loading while what was read before the link was opened is replaced', async () => {
    const read = holdNextRead(listsApi, 'fetchLists');
    await openAs(contact, `/person/${owner.id}`);
    await waitFor(() => expect(read.started()).toBe(true));
    await act(() => read.arrive());
    await screen.findByText('Cookbook');

    // The lists read before the link was opened do not hold its list.
    read.holdAgain();
    await act(() =>
      router.replace({ pathname: '/l/[code]', params: { code: SEED_CODES.birthdayLink } }),
    );
    await waitFor(() => expect(read.started()).toBe(true));

    expect(screen.getByRole('progressbar')).toBeOnTheScreen();
    expect(screen.queryByText(/no longer works/)).toBeNull();
    await act(() => read.arrive());
    expect(await screen.findByText('Coffee grinder')).toBeOnTheScreen();
  });

  it('offers "Try again" without network', async () => {
    mock.network = 'offline';
    await openAs(stranger, link);
    expect(
      await screen.findByText('No network. Check the connection and try again.'),
    ).toBeOnTheScreen();

    mock.network = 'online';
    await press('button', 'Try again');
    expect(await screen.findByText('Coffee grinder')).toBeOnTheScreen();
  });

  it('takes the owner to their own list, without reservations', async () => {
    const read = jest.spyOn(reservations, 'fetchReservations');
    await openAs(owner, link);

    expect(await screen.findByRole('button', { name: /^Coffee grinder/ })).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Birthday' })).toBeOnTheScreen();
    expect(words()).not.toMatch(/buying|I'll buy|Undo/);
    expect(read).not.toHaveBeenCalled();
  });
});

// With the app open, a link lands on top of the tabs. Leading to my own pages must go back to
// them, not lay a second set on the first.
describe('my own list link and my own page, with the app open', () => {
  it.each([
    [
      'my list link',
      { pathname: '/l/[code]', params: { code: SEED_CODES.birthdayLink } },
      'Birthday',
    ],
    ['my own page', { pathname: '/person/[id]', params: { id: owner.id } }, 'All'],
  ] as const)('leads back to the one set of tabs from %s', async (_name, href, title) => {
    const app = await openAs(owner, '/people');
    await screen.findByRole('button', { name: 'Cleo' });

    await act(() => router.push(href));

    expect(await screen.findByRole('header', { name: title })).toBeOnTheScreen();
    const stack = app.getRouterState()!.routes[0].state!.routes;
    expect(stack.map((route) => route.name)).toEqual(['(tabs)']);
    // The start screen, as after a tap on "Wishes": Back leaves the app.
    expect(router.canGoBack()).toBe(false);
  });
});

describe('the owner’s own link to "All"', () => {
  it('leads to a camera that saves a wish and opens its form', async () => {
    const main = mock.db.lists.find((l) => l.owner_id === owner.id && l.is_main)!;
    await listsApi.updateListShare(main.id, 'link');
    const { code } = mock.db.list_links.find((row) => row.list_id === main.id)!;
    await openAs(owner, `/l/${code}`);
    await screen.findByText('Sofa');

    await press('button', 'Add a wish');

    expect(await screen.findByText('Saved. What is it?')).toBeOnTheScreen();
    expect(mock.db.wishes.filter((wish) => wish.title === 'New wish')).toHaveLength(1);
  });
});

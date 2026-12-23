// The other half of the app: contacts, what they share, an invite, a list link and what I am
// buying. Each screen shows what the mock store gives the person looking, and nothing about
// the rest.
import { act, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { Linking } from 'react-native';

import RootLayout from '@/app/_layout';
import { PersonScreen } from '@/components/people/PersonScreen';
import * as connections from '@/lib/api/connections';
import { ApiError } from '@/lib/api/errors';
import * as listsApi from '@/lib/api/lists';
import { canViewList, canViewWish } from '@/lib/api/mock/rules';
import { PEOPLE, SEED_CODES } from '@/lib/api/mock/seed';
import { mock } from '@/lib/api/mock/server';
import * as previewApi from '@/lib/api/previewInvite';
import * as reservations from '@/lib/api/reservations';
import * as wishesApi from '@/lib/api/wishes';
import { i18n } from '@/lib/i18n';

import { freshApp, openApp, press, seededId } from './setupScreens';
import { holdNextRead } from './slowReads';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({ getPendingResultAsync: jest.fn(async () => null) }));

const { owner, contact, otherContact, stranger } = PEOPLE;

/** Everything a person reads or hears on the screen. */
const words = () =>
  screen.container
    .queryAll(() => true)
    .flatMap((node) => [
      node.props.accessibilityLabel,
      ...node.children.filter((c) => typeof c === 'string'),
    ])
    .filter(Boolean)
    .join('\n');

const openAs = (person: { id: string }, url: string) => {
  mock.userId = person.id;
  return openApp(url);
};

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const reserveButton = (title: string) => button(`I'll buy it: ${title}`);
const reservedBy = (title: string) =>
  mock.db.reservations.find((row) => row.wish_id === seededId(title))?.reserved_by;

beforeAll(() => i18n.changeLanguage('en'));
beforeEach(freshApp);
afterEach(() => jest.restoreAllMocks());

describe('People', () => {
  it('lists my contacts and my open invites', async () => {
    await openAs(owner, '/people');

    expect(await screen.findByRole('button', { name: /^Bo, Birthday/ })).toBeOnTheScreen();
    expect(button('Cleo')).toBeOnTheScreen();
    expect(screen.getByText('Invite link')).toBeOnTheScreen();
    expect(screen.getByText(/^Valid until /)).toBeOnTheScreen();
    expect(words()).not.toContain('Dan');

    await press('button', 'Cleo');
    expect(await screen.findByRole('header', { name: 'Cleo' })).toBeOnTheScreen();
  });

  it('leaves out an invite that has expired', async () => {
    mock.db.invites.forEach((invite) => (invite.expires_at = '2020-01-01T00:00:00.000Z'));
    await openAs(owner, '/people');

    expect(await screen.findByRole('button', { name: 'Cleo' })).toBeOnTheScreen();
    expect(screen.queryByText('Invite link')).toBeNull();
  });

  it('says when a birthday is today', async () => {
    const today = new Date();
    const pad = (part: number) => String(part).padStart(2, '0');
    mock.db.profiles.find((p) => p.id === contact.id)!.birthday =
      `1992-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
    await openAs(owner, '/people');

    expect(await screen.findByRole('button', { name: 'Bo, Birthday today' })).toBeOnTheScreen();
  });

  it('says so when there is no one', async () => {
    await openAs(stranger, '/people');

    expect(await screen.findByText('No contacts yet.')).toBeOnTheScreen();
  });

  it('shows loading, then an error with "Try again"', async () => {
    const read = holdNextRead(connections, 'fetchContacts');
    await openAs(owner, '/people');
    expect(screen.getByRole('progressbar')).toBeOnTheScreen();

    mock.network = 'offline';
    await act(() => read.arrive());
    expect(
      await screen.findByText('No network. Check the connection and try again.'),
    ).toBeOnTheScreen();

    mock.network = 'online';
    await press('button', 'Try again');
    expect(await screen.findByRole('button', { name: 'Cleo' })).toBeOnTheScreen();
  });
});

describe("a person's wishes", () => {
  it('shows what is shared with me, the categories and who has reserved', async () => {
    await openAs(contact, `/person/${owner.id}`);

    expect(await screen.findByText("You're buying it")).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Anna' })).toBeOnTheScreen();
    expect(screen.getByText(/^Birthday/)).toBeOnTheScreen();
    expect(button('All I can see')).toBeSelected();
    expect(reserveButton('Reading lamp')).toBeEnabled();
    expect(reserveButton('Headphones')).toBeEnabled();
    expect(words()).not.toMatch(/Home decor|Present for Bo|Sofa|Journal|Ceramic|Who can see/);

    await press('button', 'Christmas');
    expect(screen.queryByText('Headphones')).toBeNull();
    expect(screen.getByText('Cookbook')).toBeOnTheScreen();
  });

  it('has one chip for everything, also for someone who shares "All"', async () => {
    await openAs(owner, `/person/${contact.id}`);
    await screen.findByText('Running shoes');

    expect(screen.getAllByRole('button', { name: 'All I can see' })).toHaveLength(1);
  });

  it('shows another contact "Reserved" without a way to take it', async () => {
    await openAs(otherContact, `/person/${owner.id}`);

    expect(await screen.findByText('Reserved')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /Cookbook/ })).toBeNull();
    expect(reserveButton('Ceramic vase')).toBeEnabled();
  });

  const EVERYONE = [owner, contact, otherContact, stranger];
  const PAIRS = EVERYONE.flatMap((me) =>
    EVERYONE.filter((them) => them !== me).map((them) => [me.name, them.name, me, them] as const),
  );

  it.each(PAIRS)('shows %s only what %s shares with them', async (_me, _them, me, them) => {
    await openAs(me, `/person/${them.id}`);
    const theirs = mock.db.wishes.filter((wish) => wish.owner_id === them.id);
    const seen = theirs.filter((wish) => canViewWish(mock.db, me.id, wish.id));
    for (const wish of seen) expect(await screen.findByText(wish.title)).toBeOnTheScreen();
    await waitFor(() => expect(screen.queryByRole('progressbar')).toBeNull());

    const text = words();
    for (const wish of mock.db.wishes.filter((wish) => !seen.includes(wish))) {
      expect(text).not.toContain(wish.title);
    }
    // Whole lines: "Birthday" is a list, and "Birthday in 12 days" is not.
    const lines = text.split('\n');
    for (const list of mock.db.lists) {
      if (list.title && !canViewList(mock.db, me.id, list.id)) {
        expect(lines).not.toContain(list.title);
      }
    }
  });

  it('is not my own page: that has no sign of a reservation', async () => {
    const read = jest.spyOn(reservations, 'fetchReservations');
    await openAs(owner, `/person/${owner.id}`);

    expect(await screen.findByRole('button', { name: /^Cookbook/ })).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'All' })).toBeOnTheScreen();
    expect(words()).not.toMatch(/buying|I'll buy|Undo/);
    expect(read).not.toHaveBeenCalled();
  });

  it('says the same for someone I cannot see and someone who is not there', async () => {
    mock.db.blocks.push({ blocker_id: owner.id, blocked_id: contact.id, created_at: '' });
    await openAs(contact, `/person/${owner.id}`);
    expect(await screen.findByText('This person cannot be shown.')).toBeOnTheScreen();
    expect(words()).not.toContain('Anna');

    await act(() => router.replace({ pathname: '/person/[id]', params: { id: 'nonsense' } }));
    expect(await screen.findByText('This person cannot be shown.')).toBeOnTheScreen();
  });

  it('shows loading, then an error with "Try again"', async () => {
    const read = holdNextRead(wishesApi, 'fetchWishes');
    await openAs(contact, `/person/${owner.id}`);
    expect(screen.getByRole('progressbar')).toBeOnTheScreen();

    mock.network = 'failing';
    await act(() => read.arrive());
    expect(await screen.findByText('Something went wrong. Try again.')).toBeOnTheScreen();

    mock.network = 'online';
    await press('button', 'Try again');
    expect(await screen.findByText('Cookbook')).toBeOnTheScreen();
  });

  it('reserves and undoes', async () => {
    await openAs(contact, `/person/${owner.id}`);
    await screen.findByText("You're buying it");

    await press('button', "I'll buy it: Reading lamp");
    await waitFor(() => expect(screen.getAllByText("You're buying it")).toHaveLength(2));
    expect(reservedBy('Reading lamp')).toBe(contact.id);

    await press('button', 'Undo: Reading lamp');
    expect(
      await screen.findByRole('button', { name: "I'll buy it: Reading lamp" }),
    ).toBeOnTheScreen();
    expect(reservedBy('Reading lamp')).toBeUndefined();
  });

  it('keeps the buttons off until a slow new read has arrived', async () => {
    const read = holdNextRead(reservations, 'fetchReservations');
    const write = jest.spyOn(reservations, 'reserveWish');
    await openAs(contact, `/person/${owner.id}`);
    await waitFor(() => expect(read.started()).toBe(true));
    // The cards are there, and nothing is offered before it is known what is taken.
    expect(await screen.findByText('Cookbook')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /I'll buy it/ })).toBeNull();
    expect(words()).not.toMatch(/buying/);
    await act(() => read.arrive());
    await screen.findByRole('button', { name: "I'll buy it: Reading lamp" });

    read.holdAgain();
    await press('button', "I'll buy it: Reading lamp");
    await waitFor(() => expect(read.started()).toBe(true));
    await waitFor(() => expect(reserveButton('Reading lamp')).toBeDisabled());
    expect(reserveButton('Headphones')).toBeDisabled();
    expect(button('Undo: Cookbook')).toBeDisabled();
    await press('button', "I'll buy it: Reading lamp");
    expect(write).toHaveBeenCalledTimes(1);

    await act(() => read.arrive());
    expect(await screen.findByRole('button', { name: 'Undo: Reading lamp' })).toBeEnabled();
    expect(screen.queryByText('Someone got there first')).toBeNull();
  });

  it('keeps the buttons off while the reservation itself is slow to be written', async () => {
    const write = holdNextRead(reservations, 'reserveWish');
    await openAs(contact, `/person/${owner.id}`);
    await screen.findByRole('button', { name: "I'll buy it: Reading lamp" });

    await press('button', "I'll buy it: Reading lamp");

    await waitFor(() => expect(reserveButton('Reading lamp')).toBeDisabled());
    expect(reserveButton('Headphones')).toBeDisabled();
    expect(button('Undo: Cookbook')).toBeDisabled();
    await press('button', "I'll buy it: Reading lamp");
    expect(write.calls()).toBe(1);

    await act(() => write.arrive());
    expect(await screen.findByRole('button', { name: 'Undo: Reading lamp' })).toBeEnabled();
  });

  it('keeps the buttons off while what is taken is being read again for any reason', async () => {
    const read = holdNextRead(reservations, 'fetchReservations');
    await openAs(contact, `/person/${owner.id}`);
    await waitFor(() => expect(read.started()).toBe(true));
    await act(() => read.arrive());
    await screen.findByRole('button', { name: "I'll buy it: Reading lamp" });

    // Leaving and coming back reads again, with the last answer still on screen.
    await act(() => router.replace('/people'));
    read.holdAgain();
    await act(() => router.push({ pathname: '/person/[id]', params: { id: owner.id } }));
    await waitFor(() => expect(read.started()).toBe(true));

    expect(reserveButton('Reading lamp')).toBeDisabled();
    await act(() => read.arrive());
    await waitFor(() => expect(reserveButton('Reading lamp')).toBeEnabled());
  });

  it('offers nothing on a wish of my own, even if this screen is shown for me', async () => {
    // The routes never do this. It is the last guard if one of them forgets.
    mock.userId = owner.id;
    await renderRouter(
      { _layout: RootLayout, index: () => <PersonScreen personId={owner.id} /> },
      { initialUrl: '/' },
    );

    expect(await screen.findByText('Cookbook')).toBeOnTheScreen();
    await waitFor(() => expect(screen.queryByRole('progressbar')).toBeNull());
    expect(words()).not.toMatch(/buying|I'll buy|Undo|Reserved/);
  });

  it('keeps the buttons off when the new read fails, until "Try again" works', async () => {
    const read = holdNextRead(reservations, 'fetchReservations');
    await openAs(contact, `/person/${owner.id}`);
    await waitFor(() => expect(read.started()).toBe(true));
    await act(() => read.arrive());
    await screen.findByRole('button', { name: "I'll buy it: Reading lamp" });

    read.fail(new ApiError('network'));
    await press('button', "I'll buy it: Reading lamp");
    expect(
      await screen.findByText('No network. Showing what was loaded before.'),
    ).toBeOnTheScreen();
    expect(reserveButton('Reading lamp')).toBeDisabled();

    read.fail();
    await press('button', 'Try again');
    expect(await screen.findByRole('button', { name: 'Undo: Reading lamp' })).toBeEnabled();
  });

  it('says "Someone got there first", and shows it as reserved', async () => {
    await openAs(contact, `/person/${owner.id}`);
    await screen.findByText("You're buying it");
    mock.db.reservations.push({
      wish_id: seededId('Reading lamp'),
      reserved_by: otherContact.id,
      created_at: '',
    });

    await press('button', "I'll buy it: Reading lamp");

    expect(await screen.findByText('Someone got there first')).toBeOnTheScreen();
    expect(screen.getByText('Reserved')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /Reading lamp/ })).toBeNull();
  });

  it('takes away a wish that was taken back while the screen was open', async () => {
    await openAs(contact, `/person/${owner.id}`);
    await screen.findByText("You're buying it");
    mock.db.wishes.find((w) => w.title === 'Headphones')!.audience = 'only_me';

    await press('button', "I'll buy it: Headphones");

    expect(await screen.findByText('You can no longer do that.')).toBeOnTheScreen();
    await waitFor(() => expect(screen.queryByText('Headphones')).toBeNull());
  });

  it('says there is nothing, the same whether something is hidden or not', async () => {
    mock.db.wishes.find((w) => w.title === 'Watering can')!.audience = 'only_me';
    await openAs(owner, `/person/${otherContact.id}`);

    expect(await screen.findByText('Nothing here yet.')).toBeOnTheScreen();
    expect(words()).not.toContain('Watering');
  });
});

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

describe('an invite', () => {
  const fromAnna = `/invite/${SEED_CODES.inviteFromOwner}`;
  const dead = 'This invite no longer works. Ask for a new one.';

  it('says who it is from, and "Accept" makes the two contacts', async () => {
    await openAs(stranger, fromAnna);
    expect(await screen.findByText('Anna wants to add you as a contact.')).toBeOnTheScreen();

    await press('button', 'Accept');

    expect(await screen.findByText("You're now contacts.")).toBeOnTheScreen();
    expect(screen.getByText('Anna chooses what you get to see.')).toBeOnTheScreen();
    await press('button', 'Done');
    expect(await screen.findByRole('button', { name: /^Anna/ })).toBeOnTheScreen();
  });

  it('"Not now" leaves without accepting', async () => {
    await openAs(stranger, fromAnna);
    await screen.findByText('Anna wants to add you as a contact.');

    await press('button', 'Not now');

    expect(await screen.findByRole('header', { name: 'All' })).toBeOnTheScreen();
    expect(mock.db.invites.every((invite) => invite.accepted_at === null)).toBe(true);
  });

  it.each([
    ['their own', owner, 'This is your own invite.'],
    ['someone already a contact', contact, 'You are already contacts.'],
  ])('tells %s why not', async (_name, person, message) => {
    await openAs(person, fromAnna);
    await screen.findByText('Anna wants to add you as a contact.');

    await press('button', 'Accept');

    expect(await screen.findByText(message)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Accept' })).toBeNull();
  });

  it('says when it was used while the screen was open', async () => {
    await openAs(stranger, fromAnna);
    await screen.findByText('Anna wants to add you as a contact.');
    mock.db.invites[0].accepted_at = '2026-12-01T12:00:00.000Z';

    await press('button', 'Accept');

    expect(await screen.findByText('This invite has already been used.')).toBeOnTheScreen();
  });

  it.each([
    ['a code nobody has', `/invite/${'0'.repeat(32)}`],
    ['no code at all', '/invite/nonsense'],
  ])('says it no longer works for %s', async (_name, url) => {
    await openAs(stranger, url);

    expect(await screen.findByText(dead)).toBeOnTheScreen();
  });

  it('keeps the question when "Accept" gets no network', async () => {
    await openAs(stranger, fromAnna);
    await screen.findByText('Anna wants to add you as a contact.');
    mock.network = 'offline';

    await press('button', 'Accept');

    expect(
      await screen.findByText('No network. Check the connection and try again.'),
    ).toBeOnTheScreen();
    expect(button('Accept')).toBeEnabled();
  });

  it('shows loading, then an error with "Try again"', async () => {
    const read = holdNextRead(previewApi, 'previewInvite');
    await openAs(stranger, fromAnna);
    expect(screen.getByRole('progressbar')).toBeOnTheScreen();

    mock.network = 'failing';
    await act(() => read.arrive());
    expect(await screen.findByText('Something went wrong. Try again.')).toBeOnTheScreen();

    mock.network = 'online';
    await press('button', 'Try again');
    expect(await screen.findByText('Anna wants to add you as a contact.')).toBeOnTheScreen();
  });
});

describe('Reserved', () => {
  it('shows what I am buying, by person', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    mock.db.reservations.push({
      wish_id: seededId('Reading lamp'),
      reserved_by: contact.id,
      created_at: '',
    });
    await openAs(contact, '/reserved');

    expect(await screen.findByText('Cookbook')).toBeOnTheScreen();
    expect(screen.getByText('Reading lamp')).toBeOnTheScreen();
    expect(button('Anna')).toBeOnTheScreen();
    expect(screen.getByText(/249/)).toBeOnTheScreen();
    expect(words()).not.toContain('Board game');

    await fireEvent.press(button('Open in shop: Reading lamp'));
    expect(open).toHaveBeenCalledWith('https://example.com/reading-lamp');
  });

  it('puts the people in order of their names', async () => {
    // Anna already buys Bo's board game. Cleo's comes first in the store.
    mock.db.reservations.unshift({
      wish_id: seededId('Watering can'),
      reserved_by: owner.id,
      created_at: '',
    });
    await openAs(owner, '/reserved');
    await screen.findByText('Watering can');

    const lines = words().split('\n');
    expect(lines.indexOf('Bo')).toBeLessThan(lines.indexOf('Cleo'));
  });

  it('never shows the owner what is reserved of theirs, only what they buy', async () => {
    await openAs(owner, '/reserved');

    expect(await screen.findByText('Board game')).toBeOnTheScreen();
    expect(words()).not.toContain('Cookbook');
  });

  it('says so when there is nothing, also after a wish is taken back', async () => {
    mock.db.wishes.find((w) => w.title === 'Cookbook')!.audience = 'only_me';
    await openAs(contact, '/reserved');

    expect(await screen.findByText('Nothing reserved yet.')).toBeOnTheScreen();
    expect(words()).not.toContain('Cookbook');
  });

  it('shows loading, then an error with "Try again"', async () => {
    const read = holdNextRead(reservations, 'fetchMyReservations');
    await openAs(contact, '/reserved');
    expect(screen.getByRole('progressbar')).toBeOnTheScreen();

    mock.network = 'offline';
    await act(() => read.arrive());
    expect(
      await screen.findByText('No network. Check the connection and try again.'),
    ).toBeOnTheScreen();

    mock.network = 'online';
    await press('button', 'Try again');
    expect(await screen.findByText('Cookbook')).toBeOnTheScreen();
  });

  it('leads to the person', async () => {
    await openAs(contact, '/reserved');
    await screen.findByText('Cookbook');

    await press('button', 'Anna');

    expect(await screen.findByText("You're buying it")).toBeOnTheScreen();
  });
});

describe('the developer screen', () => {
  it.each([
    ["Open Anna's invite", 'Anna wants to add you as a contact.'],
    ["Open the link to Anna's Birthday", 'Coffee grinder'],
  ])('has "%s", as no real link exists yet', async (name, shown) => {
    await openAs(stranger, '/developer');

    await fireEvent.press(await screen.findByRole('button', { name }));

    expect(await screen.findByText(shown)).toBeOnTheScreen();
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

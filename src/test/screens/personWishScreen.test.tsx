// Someone else's wish on its own screen.
import { act, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { fireEvent, screen } from 'expo-router/testing-library';
import { Linking } from 'react-native';

import { ApiError } from '@/lib/api/errors';
import { PEOPLE, SEED_CODES } from '@/lib/api/mock/seed';
import { mock } from '@/lib/api/mock/server';
import * as photosApi from '@/lib/api/photos';
import * as reservations from '@/lib/api/reservations';
import * as wishesApi from '@/lib/api/wishes';
import { i18n } from '@/lib/i18n';

import { comeBack, pull } from '../helpers/appState';
import { askToBlock, confirmBlock } from '../helpers/block';
import { button, openAs, reserveButton, words } from '../helpers/screenQueries';
import { freshApp, openApp, press, seededId } from '../helpers/setupScreens';
import { holdNextRead, holdReads } from '../helpers/slowReads';
import { settle } from '../helpers/twoPhones';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({ getPendingResultAsync: jest.fn(async () => null) }));

const { owner, contact, otherContact, stranger } = PEOPLE;
const gone = 'This wish cannot be shown.';

beforeAll(() => i18n.changeLanguage('en'));
beforeEach(freshApp);
afterEach(() => jest.restoreAllMocks());

const wish = (title: string) => mock.db.wishes.find((w) => w.title === title)!;
const addressOf = (title: string) => `/person-wish/${seededId(title)}`;
const header = (title: string) => screen.queryByRole('header', { name: title });
const reservedBy = (title: string) =>
  mock.db.reservations.find((row) => row.wish_id === seededId(title))?.reserved_by;
const open = async (person: { id: string }, title: string) => {
  await openAs(person, addressOf(title));
  // Twice: what is taken is asked for once the wish is on screen.
  await settle();
  await settle();
};
const spyOnReservations = () => [
  jest.spyOn(reservations, 'fetchReservations'),
  jest.spyOn(reservations, 'fetchMyReservations'),
];

const CAUSES: [string, () => unknown][] = [
  ['was taken back', () => (wish('Reading lamp').audience = 'only_me')],
  ['was deleted', () => mock.db.wishes.splice(mock.db.wishes.indexOf(wish('Reading lamp')), 1)],
  [
    'has an owner who blocked me',
    () => mock.db.blocks.push({ blocker_id: owner.id, blocked_id: contact.id, created_at: '' }),
  ],
  [
    'has an owner who is no longer my contact',
    () => mock.db.connections.splice(0, mock.db.connections.length),
  ],
];
describe("someone's wish", () => {
  it('opens from their page, with everything to read before reserving', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    wish('Reading lamp').note = 'The brass one.';
    await openAs(contact, `/person/${owner.id}`);
    await screen.findByText('Reading lamp');

    await fireEvent.press(button(/^Reading lamp/));

    expect(await screen.findByRole('button', { name: 'Open in shop' })).toBeOnTheScreen();
    expect(screen).toHavePathname(addressOf('Reading lamp'));
    expect(header('Reading lamp')).toBeOnTheScreen();
    expect(screen.getByText('549 kr')).toBeOnTheScreen();
    expect(screen.getByText('Example Lighting')).toBeOnTheScreen();
    expect(screen.getByText('The brass one.')).toBeOnTheScreen();
    await waitFor(() => expect(reserveButton('Reading lamp')).toBeEnabled());
    await press('button', 'Open in shop');
    expect(open).toHaveBeenCalledWith('https://example.com/reading-lamp');
  });

  it('opens from a list opened by link, also for someone who is no contact', async () => {
    await openAs(stranger, `/l/${SEED_CODES.birthdayLink}`);
    await screen.findByText('Coffee grinder');
    await settle();

    await fireEvent.press(button(/^Coffee grinder/));
    await settle();
    await settle();

    expect(screen).toHavePathname(addressOf('Coffee grinder'));
    expect(header('Coffee grinder')).toBeOnTheScreen();
    await press('button', "I'll buy it: Coffee grinder");
    await settle();
    expect(reservedBy('Coffee grinder')).toBe(stranger.id);
  });

  it('opens from Reserved, and "Back" returns there', async () => {
    await openAs(contact, '/reserved');
    await screen.findByText('Cookbook');

    await fireEvent.press(button('Cookbook, 249 kr'));
    await settle();

    expect(header('Cookbook')).toBeOnTheScreen();
    expect(screen.getByText("You're buying it")).toBeOnTheScreen();
    await press('button', 'Back');
    await settle();
    expect(screen).toHavePathname('/reserved');
  });

  it('is opened once by two presses', async () => {
    await openAs(contact, `/person/${owner.id}`);
    await screen.findByText('Reading lamp');
    const card = button(/^Reading lamp/);

    await fireEvent.press(card);
    await fireEvent.press(card);
    await settle();
    await press('button', 'Back');
    await settle();

    expect(screen).toHavePathname(`/person/${owner.id}`);
  });

  it('is opened once by two presses on Reserved', async () => {
    await openAs(contact, '/reserved');
    await screen.findByText('Cookbook');
    const row = button('Cookbook, 249 kr');

    await fireEvent.press(row);
    await fireEvent.press(row);
    await settle();
    await press('button', 'Back');
    await settle();

    expect(screen).toHavePathname('/reserved');
  });

  it('is not opened by "I\'ll buy it" on the card', async () => {
    await openAs(contact, `/person/${owner.id}`);
    await screen.findByRole('button', { name: "I'll buy it: Reading lamp" });

    await press('button', "I'll buy it: Reading lamp");
    await settle();

    expect(screen).toHavePathname(`/person/${owner.id}`);
  });

  it('reserves and undoes', async () => {
    await open(contact, 'Reading lamp');

    await press('button', "I'll buy it: Reading lamp");
    await settle();
    expect(screen.getByText("You're buying it")).toBeOnTheScreen();
    expect(reservedBy('Reading lamp')).toBe(contact.id);

    await press('button', 'Undo: Reading lamp');
    await settle();
    expect(reserveButton('Reading lamp')).toBeEnabled();
    expect(reservedBy('Reading lamp')).toBeUndefined();
  });

  it('shows "Reserved" without a way to take it', async () => {
    await open(otherContact, 'Cookbook');

    expect(screen.getByText('Reserved')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /I'll buy it|Undo/ })).toBeNull();
  });

  it('says "Someone got there first"', async () => {
    await open(contact, 'Reading lamp');
    mock.db.reservations.push({
      wish_id: seededId('Reading lamp'),
      reserved_by: otherContact.id,
      created_at: '',
    });

    await press('button', "I'll buy it: Reading lamp");

    expect(await screen.findByText('Someone got there first')).toBeOnTheScreen();
    expect(screen.getByText('Reserved')).toBeOnTheScreen();
  });

  it('offers nothing until what is taken has been read', async () => {
    const read = holdNextRead(reservations, 'fetchReservations');
    await openAs(contact, addressOf('Cookbook'));
    await waitFor(() => expect(read.started()).toBe(true));

    expect(await screen.findByRole('header', { name: 'Cookbook' })).toBeOnTheScreen();
    expect(words()).not.toMatch(/buying|I'll buy|Reserved/);

    await act(() => read.arrive());
    expect(await screen.findByText("You're buying it")).toBeOnTheScreen();
  });

  it('says nothing about who else sees it, its lists or what is hidden', async () => {
    // In "Christmas" and "Home decor", which is shared with Cleo alone of the two.
    await open(otherContact, 'Reading lamp');

    expect(header('Reading lamp')).toBeOnTheScreen();
    expect(words()).not.toMatch(
      /Christmas|Home decor|Categor|Who can see|Only me|contacts|Everyone|link|Bo\b|Cleo/i,
    );
  });

  it('copes with a long title, a long note, and no photo, price, shop or link', async () => {
    const title = 'A very long title '.repeat(10).trim();
    const note = 'A very long note. '.repeat(100).trim();
    Object.assign(wish('Sofa'), { title, note, audience: 'people' });
    mock.db.wish_audience.push({ wish_id: seededId(title), person_id: contact.id });
    await open(contact, title);

    expect(header(title)).toBeOnTheScreen();
    expect(screen.getByText(note)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Open in shop' })).toBeNull();
    expect(words()).not.toContain('kr');
  });
});

describe('a wish that cannot be shown', () => {
  const WAYS = [
    ['coming back to the app', () => comeBack()],
    ['pulling the screen down', () => pull()],
  ] as const;

  describe.each(WAYS)('after %s', (_way, again) => {
    it.each(CAUSES)('says the same when it %s', async (_cause, happen) => {
      await open(contact, 'Reading lamp');
      const address = addressOf('Reading lamp');
      happen();

      await again();

      expect(screen.getByText(gone)).toBeOnTheScreen();
      expect(screen).toHavePathname(address);
      expect(words()).not.toMatch(/Reading lamp|Anna|removed|I'll buy|Reserved|buying/);
      await press('button', 'Back');
      expect(screen).toHavePathname('/');
    });
  });

  it.each([
    ['not shared with me', contact, () => addressOf('Sofa')],
    ['not shared with a stranger', stranger, () => addressOf('Reading lamp')],
    ['at an address with no wish', contact, () => '/person-wish/nonsense'],
  ])('says the same when it is %s', async (_cause, person, address) => {
    const asked = spyOnReservations();
    await openAs(person, address());
    await settle();

    expect(screen.getByText(gone)).toBeOnTheScreen();
    expect(words()).not.toMatch(/Sofa|Reading lamp|Anna/);
    for (const read of asked) expect(read).not.toHaveBeenCalled();
  });

  it('says so after a refused "I\'ll buy it"', async () => {
    await open(contact, 'Reading lamp');
    wish('Reading lamp').audience = 'only_me';

    await press('button', "I'll buy it: Reading lamp");

    expect(await screen.findByText(gone)).toBeOnTheScreen();
    expect(screen.getByText('You can no longer do that.')).toBeOnTheScreen();
  });

  it('is not said while the wish is being read again', async () => {
    wish('Reading lamp').audience = 'only_me';
    await open(contact, 'Reading lamp');
    expect(screen.getByText(gone)).toBeOnTheScreen();
    wish('Reading lamp').audience = 'lists';
    const read = holdNextRead(wishesApi, 'fetchWish');
    await comeBack();

    expect(screen.queryByText(gone)).toBeNull();
    expect(screen.getByRole('progressbar')).toBeOnTheScreen();
    await act(() => read.arrive());
    await settle();
    expect(header('Reading lamp')).toBeOnTheScreen();
  });

  it('is not shown from the cache after "Block" on this phone', async () => {
    await openAs(contact, `/person/${owner.id}`);
    await screen.findByText('Reading lamp');
    await fireEvent.press(button(/^Reading lamp/));
    await settle();
    await press('button', 'Back');
    await settle();
    await askToBlock('Anna');
    await confirmBlock();
    await settle();

    const read = holdNextRead(wishesApi, 'fetchWish');
    await act(async () =>
      router.push({ pathname: '/person-wish/[id]', params: { id: seededId('Reading lamp') } }),
    );

    expect(screen.queryByText('Reading lamp')).toBeNull();
    await act(() => read.arrive());
    await settle();
    expect(screen.getByText(gone)).toBeOnTheScreen();
  });
});

// The reads after a press, which finish in whichever order. The refusal is told after both.
describe('a press that lands on a wish that has just gone', () => {
  const ORDERS = [
    ['the wish', ['wish', 'taken']],
    ['what is taken', ['taken', 'wish']],
  ] as const;

  // Holds the two reads made after a press, and hands them over in the given order.
  async function pressAndArrive(
    name: string,
    order: readonly ('wish' | 'taken')[],
    happen: () => unknown,
    // A write that got no answer is first checked against what is taken.
    { unanswered = false } = {},
  ) {
    const reads = {
      wish: holdNextRead(wishesApi, 'fetchWish'),
      taken: holdNextRead(reservations, 'fetchReservations'),
    };
    await open(contact, 'Reading lamp');
    await act(() => reads.wish.arrive());
    await settle();
    await act(() => reads.taken.arrive());
    await settle();
    if (name.startsWith('Undo')) {
      await press('button', "I'll buy it: Reading lamp");
      await settle();
    }
    reads.wish.holdAgain();
    reads.taken.holdAgain();
    happen();
    await press('button', name);
    await settle();
    if (unanswered) {
      // In one go: the next read is made as soon as the check has its answer.
      await act(async () => {
        reads.taken.arrive();
        reads.taken.holdAgain();
      });
      await settle();
    }
    for (const read of order) {
      await act(() => reads[read].arrive());
      await settle();
    }
  }

  describe.each(ORDERS)('with %s read first', (_first, order) => {
    it.each(CAUSES)('says the same refusal when it %s', async (_cause, happen) => {
      await pressAndArrive("I'll buy it: Reading lamp", order, happen);

      expect(screen.getByText(gone)).toBeOnTheScreen();
      expect(screen.getByText('You can no longer do that.')).toBeOnTheScreen();
      expect(words()).not.toMatch(/Reading lamp|Anna|removed|blocked|contact/);
    });

    it('says that "Undo" failed', async () => {
      jest.spyOn(reservations, 'unreserveWish').mockRejectedValue(new ApiError('unknown'));

      const happen = () => (wish('Reading lamp').audience = 'only_me');
      await pressAndArrive('Undo: Reading lamp', order, happen, { unanswered: true });

      expect(screen.getByText(gone)).toBeOnTheScreen();
      expect(screen.getByText('Something went wrong. Try again.')).toBeOnTheScreen();
    });
  });

  it('says nothing of an "Undo" that went through', async () => {
    mock.db.reservations.push({
      wish_id: seededId('Reading lamp'),
      reserved_by: contact.id,
      created_at: '',
    });
    await open(contact, 'Reading lamp');
    wish('Reading lamp').audience = 'only_me';

    await press('button', 'Undo: Reading lamp');
    await settle();
    await comeBack();

    expect(screen.getByText(gone)).toBeOnTheScreen();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(reservedBy('Reading lamp')).toBeUndefined();
  });

  it.each(["I'll buy it", 'Undo'])('writes once for two presses on "%s"', async (label) => {
    const write = holdNextRead(reservations, label === 'Undo' ? 'unreserveWish' : 'reserveWish');
    if (label === 'Undo') {
      mock.db.reservations.push({
        wish_id: seededId('Reading lamp'),
        reserved_by: contact.id,
        created_at: '',
      });
    }
    await open(contact, 'Reading lamp');

    await press('button', `${label}: Reading lamp`);
    // Once the screen is drawn again. Two presses before that are WISH-16.
    await settle();
    await press('button', `${label}: Reading lamp`);

    expect(write.calls()).toBe(1);
    await act(() => write.arrive());
  });
});

describe('the photo', () => {
  const PATH = `${owner.id}/lamp.jpg`;
  const URI = 'https://example.com/lamp.jpg';
  const sources = () =>
    screen.container
      .queryAll((node) => node.props.source?.uri !== undefined)
      .map((node) => node.props.source.uri);
  beforeEach(() => {
    wish('Reading lamp').image_path = PATH;
    mock.db.photos[PATH] = URI;
  });

  it('is shown', async () => {
    await open(contact, 'Reading lamp');

    expect(sources()).toContain(URI);
  });

  it('leaves the rest of the screen when its address cannot be read', async () => {
    jest.spyOn(photosApi, 'fetchPhotoUrl').mockRejectedValue(new ApiError('network'));
    await open(contact, 'Reading lamp');

    expect(sources()).toEqual([]);
    expect(header('Reading lamp')).toBeOnTheScreen();
    expect(reserveButton('Reading lamp')).toBeEnabled();
    expect(button('Open in shop')).toBeOnTheScreen();
  });

  it.each([
    ['the contact it is shared with', contact, 1],
    ['a stranger', stranger, 0],
  ])('has its address asked for by %s as often as it should', async (_who, person, times) => {
    const asked = jest.spyOn(photosApi, 'fetchPhotoUrl');

    await open(person, 'Reading lamp');

    expect(asked.mock.calls).toEqual(times ? [[PATH]] : []);
  });
});

describe('an address opened by someone who may not', () => {
  it('leads someone signed out to sign-in, and nothing is read', async () => {
    const read = jest.spyOn(wishesApi, 'fetchWish');
    mock.userId = null;
    await openApp(addressOf('Reading lamp'));
    await settle();

    expect(screen).toHavePathname('/sign-in');
    expect(words()).not.toContain('Reading lamp');
    expect(read).not.toHaveBeenCalled();
  });

  it.each<[string, '/developer' | '/me', string]>([
    ['the developer screen switches person', '/developer', 'Anna'],
    ['a log out', '/me', 'Log out'],
  ])('keeps nothing of the open wish when %s', async (_how, over, control) => {
    mock.db.reservations.push({
      wish_id: seededId('Reading lamp'),
      reserved_by: contact.id,
      created_at: '',
    });
    await open(contact, 'Reading lamp');
    expect(screen.getByText("You're buying it")).toBeOnTheScreen();
    await act(async () => router.push(over));
    await settle();
    const asked = spyOnReservations();

    await press('button', control);
    await settle();
    await settle();

    expect(words()).not.toMatch(/buying|I'll buy|Undo: /);
    if (over === '/developer') {
      await act(async () =>
        router.push({ pathname: '/person-wish/[id]', params: { id: seededId('Reading lamp') } }),
      );
      await settle();
      await settle();
      expect(screen).toHavePathname(`/wish/${seededId('Reading lamp')}`);
      expect(words()).not.toMatch(/buying|I'll buy|Undo: /);
    }
    for (const read of asked) expect(read).not.toHaveBeenCalled();
  });
});

describe('another wish in the same screen', () => {
  it('takes nothing over from the one before', async () => {
    await open(contact, 'Reading lamp');
    mock.db.reservations.push({
      wish_id: seededId('Reading lamp'),
      reserved_by: otherContact.id,
      created_at: '',
    });
    await press('button', "I'll buy it: Reading lamp");
    await settle();
    expect(screen.getByText('Someone got there first')).toBeOnTheScreen();

    await act(async () => router.setParams({ id: seededId('Coffee grinder') }));
    await settle();

    expect(screen.queryByText('Someone got there first')).toBeNull();
  });
});

describe('reading again', () => {
  it('happens when the screen is shown again', async () => {
    await open(contact, 'Reading lamp');
    await act(async () => router.push('/blocked'));
    await settle();
    wish('Reading lamp').note = 'Added meanwhile.';

    await act(async () => router.back());
    await settle();

    expect(screen.getByText('Added meanwhile.')).toBeOnTheScreen();
  });

  it('never shows an answer that lands late', async () => {
    const read = holdReads(wishesApi, 'fetchWish');
    await openAs(contact, addressOf('Reading lamp'));
    await settle();
    wish('Reading lamp').audience = 'only_me';
    await comeBack();

    await act(async () => read.arrive(1));
    await settle();
    await act(async () => read.arrive(0));
    await settle();

    expect(screen.getByText(gone)).toBeOnTheScreen();
    expect(words()).not.toContain('Reading lamp');
  });
});

describe('the states of the screen', () => {
  it('shows loading, then an error with "Try again"', async () => {
    const read = holdNextRead(wishesApi, 'fetchWish');
    await openAs(contact, addressOf('Reading lamp'));
    expect(screen.getByRole('progressbar')).toBeOnTheScreen();

    mock.network = 'offline';
    await act(() => read.arrive());
    expect(
      await screen.findByText('No network. Check the connection and try again.'),
    ).toBeOnTheScreen();

    mock.network = 'online';
    await press('button', 'Try again');
    expect(await screen.findByRole('header', { name: 'Reading lamp' })).toBeOnTheScreen();
  });

  it('keeps what was loaded when reading again fails', async () => {
    await open(contact, 'Reading lamp');
    mock.network = 'offline';

    await pull();

    expect(header('Reading lamp')).toBeOnTheScreen();
    expect(screen.getByText('No network. Showing what was loaded before.')).toBeOnTheScreen();
  });

  it('says so when what is taken cannot be read, and offers nothing', async () => {
    jest.spyOn(reservations, 'fetchReservations').mockRejectedValue(new ApiError('unknown'));
    await open(contact, 'Reading lamp');

    expect(screen.getByText('Something went wrong. Try again.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /I'll buy it/ })).toBeNull();
  });
});

describe('my own wish at this address', () => {
  it('goes to my own screen for it, and nothing about reservations is asked for', async () => {
    const asked = spyOnReservations();
    // Reserved by Bo, which Anna must never learn.
    await open(owner, 'Cookbook');

    expect(screen).toHavePathname(`/wish/${seededId('Cookbook')}`);
    expect(button('Edit')).toBeOnTheScreen();
    expect(words()).not.toMatch(/buying|I'll buy|Undo|Reserved/);
    for (const read of asked) expect(read).not.toHaveBeenCalled();
  });

  it('does so also after another person has had it open', async () => {
    await open(contact, 'Cookbook');
    await act(async () => router.dismissTo('/'));
    await press('tab', 'Me');
    await press('button', 'Log out');
    await settle();
    await fireEvent.changeText(screen.getByLabelText('Email'), 'anna@example.com');
    await press('button', 'Send code');
    await settle();
    await fireEvent.changeText(screen.getByLabelText('Code'), '123456');
    await settle();
    const asked = spyOnReservations();

    await act(async () =>
      router.push({ pathname: '/person-wish/[id]', params: { id: seededId('Cookbook') } }),
    );
    await settle();

    expect(screen).toHavePathname(`/wish/${seededId('Cookbook')}`);
    // Not "Reserved": that is also the name of a tab below.
    expect(words()).not.toMatch(/buying|I'll buy|Undo/);
    for (const read of asked) expect(read).not.toHaveBeenCalled();
  });
});

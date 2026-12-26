// A read that is already on its way may have been answered before what somebody else changed. So
// coming back, showing a screen again and pulling make a new one, and only its answer counts.
import { act } from '@testing-library/react-native';
import { router } from 'expo-router';
import { fireEvent, screen } from 'expo-router/testing-library';

import { newId } from '@/lib/api/mock/db';
import { PEOPLE, SEED_CODES } from '@/lib/api/mock/seed';
import { mock } from '@/lib/api/mock/server';
import * as contactsApi from '@/lib/api/connections';
import * as invitesApi from '@/lib/api/invites';
import * as openedApi from '@/lib/api/listLinkAccess';
import * as openListLinkApi from '@/lib/api/openListLink';
import * as profilesApi from '@/lib/api/profiles';
import * as reservationsApi from '@/lib/api/reservations';
import * as wishesApi from '@/lib/api/wishes';
import { i18n } from '@/lib/i18n';

import { comeBack, pull } from '../helpers/appState';
import { button, openAs, reserveButton } from '../helpers/screenQueries';
import { freshApp, press } from '../helpers/setupScreens';
import { holdReads } from '../helpers/slowReads';
import { settle } from '../helpers/twoPhones';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({ getPendingResultAsync: jest.fn(async () => null) }));

const { owner, contact: bo, stranger: dan } = PEOPLE;
const gone = 'This person cannot be shown.';
const noNetwork = 'No network. Check the connection and try again.';

beforeAll(() => i18n.changeLanguage('en'));
beforeEach(freshApp);
afterEach(() => jest.restoreAllMocks());

const open = async (person: { id: string }, url: string) => {
  await openAs(person, url);
  await settle();
};
const list = (title: string) => mock.db.lists.find((l) => l.title === title)!;
const see = (title: string) => screen.queryByText(title);
const spinning = () => screen.getByTestId('pull-to-refresh').props.refreshing;
const arrive = async (read: { arrive: (n: number) => void }, n: number) => {
  await act(async () => read.arrive(n));
  await settle();
};
const annas = (id: unknown) => id === owner.id;

// Another screen lies over the page, and is closed again.
const showAgain = async () => {
  await act(async () => router.push('/blocked'));
  await settle();
  await act(async () => router.back());
  await settle();
};

const WAYS = [
  ['coming back to the app', () => comeBack()],
  ['pulling the screen down', () => pull()],
  ['showing the page again', showAgain],
] as const;

describe.each(WAYS)('%s while a read is on its way', (_name, again) => {
  const page = `/person/${owner.id}`;
  const takeBack = () => (list('Christmas').share = 'private');

  it('makes the first read anew, and the old answer never shows', async () => {
    const read = holdReads(wishesApi, 'fetchWishes', annas);
    await open(bo, page);
    takeBack();

    await again();
    expect(read.calls()).toBe(2);
    await arrive(read, 1);
    expect(see('Headphones')).toBeOnTheScreen();
    expect(see('Cookbook')).toBeNull();

    await arrive(read, 0);
    expect(see('Cookbook')).toBeNull();
  });

  it('makes a later read anew too, with the page on screen', async () => {
    const read = holdReads(wishesApi, 'fetchWishes', annas);
    await open(bo, page);
    await arrive(read, 0);
    await comeBack();
    takeBack();

    await again();
    expect(read.calls()).toBe(3);
    await arrive(read, 2);
    await arrive(read, 1);

    expect(see('Headphones')).toBeOnTheScreen();
    expect(see('Cookbook')).toBeNull();
  });

  it('shows nothing but the wait for a first read: no error, nothing empty, nobody gone', async () => {
    const read = holdReads(profilesApi, 'fetchProfile', annas);
    await open(bo, page);

    await again();

    expect(screen.getByRole('progressbar')).toBeOnTheScreen();
    expect(see(gone)).toBeNull();
    expect(see(noNetwork)).toBeNull();
    await arrive(read, read.calls() - 1);
    expect(screen.getByRole('header', { name: 'Anna' })).toBeOnTheScreen();
  });
});

describe('an invite opened while my invites are being read', () => {
  it('does not take that answer to mean it is not mine', async () => {
    const read = holdReads(invitesApi, 'fetchInvites');
    await open(owner, '/people');
    const code = 'b2'.repeat(16);
    mock.db.invites.push({ ...mock.db.invites[0], id: 'later', code });

    await act(async () => router.navigate(`/invite/${code}`));
    await settle();
    await arrive(read, 0);
    expect(screen.queryByRole('button', { name: 'Accept' })).toBeNull();

    await arrive(read, read.calls() - 1);
    expect(screen.getByText('This is your own invite.')).toBeOnTheScreen();
  });
});

describe('a pull on People', () => {
  it('after a block leaves out a list opened by link, though an older answer names it', async () => {
    mock.userId = dan.id;
    await openListLinkApi.openListLink(SEED_CODES.birthdayLink);
    const read = holdReads(openedApi, 'fetchOpenedLists');
    await open(dan, '/people');
    mock.db.blocks.push({ blocker_id: owner.id, blocked_id: dan.id, created_at: '' });

    await pull();
    await arrive(read, 1);
    await arrive(read, 0);

    expect(screen.queryByRole('button', { name: 'Anna, Birthday' })).toBeNull();
    expect(screen.getByText('No contacts yet.')).toBeOnTheScreen();
  });
});

describe('People shown again while its first read is on its way', () => {
  const away = async () => {
    await press('tab', 'Me');
    await settle();
    await press('tab', 'People');
    await settle();
  };

  it('waits for the new one, and does not say there is nobody', async () => {
    const read = holdReads(contactsApi, 'fetchContacts');
    await open(owner, '/people');

    await away();

    expect(screen.getByRole('progressbar')).toBeOnTheScreen();
    expect(see('No contacts yet.')).toBeNull();
    await arrive(read, read.calls() - 1);
    expect(button(/^Bo/)).toBeOnTheScreen();
  });

  it('is read once when it is shown first', async () => {
    const read = holdReads(contactsApi, 'fetchContacts');

    await open(owner, '/people');

    expect(read.calls()).toBe(1);
  });
});

describe('several reads on their way', () => {
  it('end with the answer to the last one, whatever arrives after it', async () => {
    const read = holdReads(contactsApi, 'fetchContacts');
    await open(owner, '/people');
    await arrive(read, 0);
    const join = () =>
      mock.db.connections.push({ id: newId(), user_a: owner.id, user_b: dan.id, created_at: '' });

    await comeBack();
    await comeBack();
    await comeBack(join);
    await arrive(read, read.calls() - 1);
    await arrive(read, 1);
    await arrive(read, 2);

    expect(read.calls()).toBe(4);
    expect(button(/^Dan/)).toBeOnTheScreen();
  });

  it.each([
    ['a first read', false],
    ['a page on screen', true],
  ])(
    'of a pull and coming back end the spinner and show the newest, with %s',
    async (_n, shown) => {
      const read = holdReads(wishesApi, 'fetchWishes', annas);
      await open(bo, `/person/${owner.id}`);
      if (shown) await arrive(read, 0);
      await pull();
      expect(spinning()).toBe(true);
      list('Christmas').share = 'private';

      await comeBack();
      await arrive(read, read.calls() - 1);

      expect(spinning()).toBe(false);
      expect(see('Headphones')).toBeOnTheScreen();
      expect(see('Cookbook')).toBeNull();
      for (let n = 0; n < read.calls() - 1; n += 1) await arrive(read, n);
      expect(see('Cookbook')).toBeNull();
    },
  );
});

// Holds a write before it reaches the server.
function holdWrite(module: object, name: string) {
  const api = module as Record<string, (...args: never[]) => Promise<unknown>>;
  const real = api[name];
  let send = () => {};
  jest.spyOn(api, name).mockImplementation(
    ((...args: never[]) =>
      new Promise((resolve, reject) => {
        send = () => void real(...args).then(resolve, reject);
      })) as never,
  );
  return async () => {
    await act(async () => send());
    await settle();
  };
}

describe('a write on its way when the app comes back', () => {
  it('of a reservation is made, and the older answer does not undo it on screen', async () => {
    const send = holdWrite(reservationsApi, 'reserveWish');
    const read = holdReads(reservationsApi, 'fetchReservations', annas);
    await open(bo, `/person/${owner.id}`);
    await arrive(read, 0);
    await fireEvent.press(reserveButton('Headphones'));
    await comeBack();

    await send();
    // The read the reservation waits for is replaced, and "Reserve" stays off all the same.
    await comeBack();
    expect(reserveButton('Headphones')).toBeDisabled();
    await arrive(read, read.calls() - 1);
    await arrive(read, 1);

    const taken = mock.db.reservations.filter((row) => row.reserved_by === bo.id);
    expect(taken.map((row) => row.wish_id)).toContain(
      mock.db.wishes.find((w) => w.title === 'Headphones')!.id,
    );
    expect(screen.getAllByText("You're buying it")).toHaveLength(taken.length);
  });

  it('of my name is made, and no older answer puts the old name back', async () => {
    const send = holdWrite(profilesApi, 'updateProfile');
    const read = holdReads(profilesApi, 'fetchProfile', annas);
    await open(owner, '/me');
    await arrive(read, 0);
    await press('button', 'Edit profile');
    await settle();
    await fireEvent.changeText(screen.getByLabelText('Name'), 'Zelda');
    await press('button', 'Save');
    await comeBack();
    const before = read.calls() - 1;

    await send();
    // The read after the write is on its way, and another return replaces it.
    await comeBack();
    expect(see('Zelda')).toBeOnTheScreen();
    await arrive(read, before);
    expect(see('Zelda')).toBeOnTheScreen();
    await arrive(read, read.calls() - 1);

    expect(see('Zelda')).toBeOnTheScreen();
    expect(see('Anna')).toBeNull();
  });
});

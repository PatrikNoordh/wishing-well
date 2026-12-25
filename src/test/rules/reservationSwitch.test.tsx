// Changing account on one phone, by log out or by the developer screen, never shows a
// reservation to the owner, also when an answer lands after the change.
import { act } from '@testing-library/react-native';
import { router, type Href } from 'expo-router';
import { screen } from 'expo-router/testing-library';
import { AccessibilityInfo } from 'react-native';

import { ApiError } from '@/lib/api/errors';
import { PEOPLE } from '@/lib/api/mock/seed';
import { mock } from '@/lib/api/mock/server';
import * as reservations from '@/lib/api/reservations';
import { i18n } from '@/lib/i18n';

import { words } from '../helpers/screenQueries';
import { freshApp, openApp, press, seededId } from '../helpers/setupScreens';
import { myWishes, signIn } from '../helpers/signInSteps';
import { holdNextRead } from '../helpers/slowReads';
import { settle } from '../helpers/twoPhones';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({ getPendingResultAsync: jest.fn(async () => null) }));

const { owner, contact } = PEOPLE;
/** What a screen reader has been told since the last look. */
const said = () => jest.mocked(AccessibilityInfo.announceForAccessibility).mock.calls.flat();
const forget = () => jest.mocked(AccessibilityInfo.announceForAccessibility).mockClear();

const SIGN =
  /BADGE|buying|I'll buy|Undo|got there first|was not reserved|could not be confirmed|Board game/;

/** Nothing of a reservation in what is read or heard, on screen or under it. */
const expectNoSign = () =>
  expect(
    words()
      .split('\n')
      .filter((line) => SIGN.test(line)),
  ).toEqual([]);

beforeAll(async () => {
  await i18n.changeLanguage('en');
  // The badge reads "Reserved", as the tab does, so it is told apart here.
  i18n.addResource('en', 'translation', 'reserve.reserved', 'BADGE');
  i18n.addResource('en', 'translation', 'reserve.reservedBy', 'BADGE {{name}}');
});
beforeEach(() => {
  freshApp();
  mock.userId = contact.id;
});
afterEach(() => jest.restoreAllMocks());

const go = async (href: Href) => {
  await act(async () => router.navigate(href));
  await settle();
  await settle();
};

const BY = {
  'log out and sign-in': async () => {
    await go('/me');
    await press('button', 'Log out');
    await screen.findByRole('button', { name: 'Send code' });
    await signIn('anna@example.com');
    await myWishes();
  },
  'the developer screen': async () => {
    await go('/developer');
    await press('button', 'Anna');
    await settle();
  },
};

// Everywhere the owner could look.
async function expectNothing() {
  const places: Href[] = [
    '/',
    `/wish/${seededId('Cookbook')}`,
    `/edit/${seededId('Cookbook')}`,
    `/person/${owner.id}`,
    `/person-wish/${seededId('Cookbook')}`,
    '/people',
    '/me',
  ];
  for (const place of places) {
    await go(place);
    expectNoSign();
  }
  await go('/reserved');
  // Anna's own shopping list: Bo's board game, and no card of a wish of hers.
  expect(screen.getByRole('button', { name: /^Board game/ })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Cookbook, 249 kr' })).toBeNull();
}

// What is still on its way when the account changes: the test hands it over afterwards.
const LATE: [string, keyof typeof reservations, () => unknown][] = [
  ['a read of what is taken', 'fetchReservations', () => {}],
  ['a reservation', 'reserveWish', () => press('button', "I'll buy it: Reading lamp")],
  [
    'a refused reservation',
    'reserveWish',
    async () => {
      mock.db.reservations.push({
        wish_id: seededId('Reading lamp'),
        reserved_by: PEOPLE.otherContact.id,
        created_at: '',
      });
      await press('button', "I'll buy it: Reading lamp");
    },
  ],
  ['an "Undo"', 'unreserveWish', () => press('button', 'Undo: Cookbook')],
];

describe.each(Object.entries(BY))('changing account by %s', (_way, change) => {
  it.each(LATE)('shows the owner nothing when %s lands late', async (_what, name, start) => {
    const held = holdNextRead(reservations, name);
    await openApp(`/person/${owner.id}`);
    await settle();
    await start();
    await settle();

    await change();
    forget();
    await act(async () => held.arrive());
    await settle();

    expect(mock.userId).toBe(owner.id);
    expectNoSign();
    expect(said()).toEqual([]);
    await expectNothing();
  });

  it('asks nothing more for the last person when their write got no answer', async () => {
    let fail = () => {};
    jest.spyOn(reservations, 'reserveWish').mockImplementation(
      () =>
        new Promise((_resolve, reject) => {
          fail = () => reject(new ApiError('network'));
        }),
    );
    const read = jest.spyOn(reservations, 'fetchReservations');
    await openApp(`/person/${owner.id}`);
    await settle();
    await press('button', "I'll buy it: Reading lamp");
    await settle();
    await change();
    read.mockClear();
    forget();

    await act(async () => fail());
    await settle();

    expect(read).not.toHaveBeenCalled();
    expectNoSign();
    expect(said()).toEqual([]);
  });
});

describe('what else could be said after the account has changed', () => {
  const NOT_RESERVED = /was not reserved/;

  it('takes a message on screen away with the account', async () => {
    await openApp(`/person/${owner.id}`);
    await settle();
    mock.db.reservations.push({
      wish_id: seededId('Reading lamp'),
      reserved_by: PEOPLE.otherContact.id,
      created_at: '',
    });
    mock.delayMs = 100;
    await press('button', "I'll buy it: Reading lamp");
    await press('button', 'Back');
    await act(() => jest.advanceTimersByTimeAsync(400));
    expect(screen.getByText(NOT_RESERVED)).toBeOnTheScreen();
    mock.delayMs = 0;
    forget();

    await go('/developer');
    await press('button', 'Anna');
    await settle();

    expect(screen.queryByText(NOT_RESERVED)).toBeNull();
    expect(said()).toEqual([]);
  });

  it.each([
    ['nobody, after a log out', async () => press('button', 'Log out')],
    [
      'another contact',
      async () => {
        await go('/developer');
        await press('button', 'Cleo');
      },
    ],
  ])('says nothing of a press to %s', async (who, change) => {
    const held = holdNextRead(reservations, 'reserveWish');
    await openApp(`/person/${owner.id}`);
    await settle();
    await press('button', "I'll buy it: Reading lamp");
    await settle();
    if (who.startsWith('nobody')) await go('/me');
    await change();
    await settle();
    forget();

    await act(async () => held.arrive());
    await settle();

    expect(said()).toEqual([]);
    expect(screen.queryByText(/buying|could not|not reserved/)).toBeNull();
  });
});

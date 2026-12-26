// "Reserved" carries a name only when the viewer knows the person: they are the viewer's own
// contact. Everyone else reads "Reserved", with nothing to tell that there was a name to give.
import { act } from '@testing-library/react-native';
import { screen } from 'expo-router/testing-library';

import * as connections from '@/lib/api/connections';
import { ApiError } from '@/lib/api/errors';
import { PEOPLE, SEED_CODES } from '@/lib/api/mock/seed';
import { mock } from '@/lib/api/mock/server';
import { DISPLAY_NAME_MAX_LENGTH } from '@/lib/constants';
import { i18n } from '@/lib/i18n';

import { comeBack } from '../helpers/appState';
import { openAs, words } from '../helpers/screenQueries';
import { freshApp, press, seededId } from '../helpers/setupScreens';
import { settle } from '../helpers/twoPhones';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({ getPendingResultAsync: jest.fn(async () => null) }));

const { owner, contact, otherContact, stranger } = PEOPLE;

beforeAll(() => i18n.changeLanguage('en'));
beforeEach(freshApp);
afterEach(() => jest.restoreAllMocks());

const connect = (a: string, b: string) =>
  mock.db.connections.push({ id: `${a}-${b}`, user_a: a, user_b: b, created_at: '' });
const disconnect = (a: string, b: string) =>
  (mock.db.connections = mock.db.connections.filter((c) => c.user_a !== a || c.user_b !== b));
const rename = (id: string, name: string) =>
  (mock.db.profiles.find((p) => p.id === id)!.display_name = name);

// Cleo looks at Anna's cookbook, which Bo has reserved.
const PLACES = [
  ['on the card', () => `/person/${owner.id}`],
  ['on the wish’s own screen', () => `/person-wish/${seededId('Cookbook')}`],
] as const;

async function look(person: { id: string }, url: string) {
  await openAs(person, url);
  await settle();
  await settle();
}

describe.each(PLACES)('"Reserved" %s', (_place, url) => {
  it('names a contact of mine', async () => {
    connect(contact.id, otherContact.id);

    await look(otherContact, url());

    expect(screen.getByText('Reserved by Bo')).toBeOnTheScreen();
  });

  it.each([
    ['someone I do not know', () => {}],
    [
      'someone I have blocked',
      () => {
        mock.db.blocks.push({
          blocker_id: otherContact.id,
          blocked_id: contact.id,
          created_at: '',
        });
      },
    ],
    [
      'someone who has blocked me',
      () => {
        mock.db.blocks.push({
          blocker_id: contact.id,
          blocked_id: otherContact.id,
          created_at: '',
        });
      },
    ],
  ])('says "Reserved" alone for %s', async (_who, arrange) => {
    arrange();

    await look(otherContact, url());

    expect(screen.getByText('Reserved')).toBeOnTheScreen();
    expect(words()).not.toMatch(/Reserved by|\bBo\b/);
  });

  it('drops the name once the contact has ended', async () => {
    connect(contact.id, otherContact.id);
    await look(otherContact, url());
    expect(screen.getByText('Reserved by Bo')).toBeOnTheScreen();

    await comeBack(() => disconnect(contact.id, otherContact.id));
    await act(() => jest.advanceTimersByTimeAsync(100));

    expect(screen.getByText('Reserved')).toBeOnTheScreen();
    expect(words()).not.toMatch(/Reserved by|\bBo\b/);
  });

  it('follows a changed name, a long one too', async () => {
    connect(contact.id, otherContact.id);
    await look(otherContact, url());
    const long = 'B'.repeat(DISPLAY_NAME_MAX_LENGTH);

    await comeBack(() => rename(contact.id, long));

    expect(screen.getByText(`Reserved by ${long}`)).toBeOnTheScreen();
    await comeBack(() => rename(contact.id, ''));
    expect(screen.getByText('Reserved')).toBeOnTheScreen();
    expect(words()).not.toContain('Reserved by');
  });
});

describe.each(PLACES)('when my contacts cannot be read, %s', (_place, url) => {
  const failed = 'Something went wrong. Try again.';

  it('says "Reserved" alone, with "Try again"', async () => {
    connect(contact.id, otherContact.id);
    const real = connections.fetchContacts;
    let fails = true;
    jest
      .spyOn(connections, 'fetchContacts')
      .mockImplementation(() => (fails ? Promise.reject(new ApiError('unknown')) : real()));

    await look(otherContact, url());

    expect(screen.getByText('Reserved')).toBeOnTheScreen();
    expect(screen.getByText(failed)).toBeOnTheScreen();
    expect(words()).not.toMatch(/Reserved by|\bBo\b/);
    fails = false;
    await press('button', 'Try again');
    await settle();
    expect(screen.getByText('Reserved by Bo')).toBeOnTheScreen();
    expect(screen.queryByText(failed)).toBeNull();
  });

  it('drops a name it had, as it can no longer be checked', async () => {
    connect(contact.id, otherContact.id);
    const real = connections.fetchContacts;
    let fails = false;
    jest
      .spyOn(connections, 'fetchContacts')
      .mockImplementation(() => (fails ? Promise.reject(new ApiError('unknown')) : real()));
    await look(otherContact, url());
    expect(screen.getByText('Reserved by Bo')).toBeOnTheScreen();

    await comeBack(() => (fails = true));

    expect(screen.getByText('Reserved')).toBeOnTheScreen();
    expect(words()).not.toContain('Reserved by');
  });
});

it('names the one of two contacts of the same name who has it', async () => {
  connect(contact.id, otherContact.id);
  connect(stranger.id, otherContact.id);
  rename(stranger.id, 'Bo');

  await look(otherContact, `/person/${owner.id}`);

  expect(screen.getAllByText('Reserved by Bo')).toHaveLength(1);
});

// Dan came by the link to "Birthday" and is nobody's contact.
describe('on a list opened by link', () => {
  it('says "Reserved" alone to someone who came by the link', async () => {
    mock.db.reservations.push({
      wish_id: seededId('Coffee grinder'),
      reserved_by: contact.id,
      created_at: '',
    });

    await look(stranger, `/l/${SEED_CODES.birthdayLink}`);

    expect(screen.getByText('Reserved')).toBeOnTheScreen();
    expect(words()).not.toMatch(/Reserved by|\bBo\b/);
  });
});

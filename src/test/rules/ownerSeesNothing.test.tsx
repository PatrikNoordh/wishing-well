// The owner never learns that a wish is reserved: every screen of theirs reads the same, and
// asks the same, whether their wishes are reserved or not.
import { act } from '@testing-library/react-native';
import { router, type Href } from 'expo-router';
import { screen } from 'expo-router/testing-library';

import { PEOPLE } from '@/lib/api/mock/seed';
import { mock } from '@/lib/api/mock/server';
import * as reservations from '@/lib/api/reservations';
import { i18n } from '@/lib/i18n';

import { words } from '../helpers/screenQueries';
import { freshApp, openApp, press, seededId } from '../helpers/setupScreens';
import { settle } from '../helpers/twoPhones';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({ getPendingResultAsync: jest.fn(async () => null) }));

const { owner, contact, stranger } = PEOPLE;

beforeAll(() => i18n.changeLanguage('en'));
afterEach(() => jest.restoreAllMocks());

/** Everything the owner reads or hears, and what is asked about reservations. */
async function walk(reserved: boolean) {
  freshApp();
  mock.db.reservations = mock.db.reservations.filter((r) => r.reserved_by === owner.id);
  if (reserved) {
    for (const wish of mock.db.wishes.filter((w) => w.owner_id === owner.id)) {
      mock.db.reservations.push({
        wish_id: wish.id,
        reserved_by: wish.title === 'Coffee grinder' ? stranger.id : contact.id,
        created_at: '',
      });
    }
  }
  const read = jest.spyOn(reservations, 'fetchReservations');
  const seen: string[] = [];
  const look = async () => {
    await settle();
    await settle();
    // Ids differ between two seeds, so they are blanked.
    seen.push(words().replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, 'id'));
  };
  const app = await openApp('/');
  const id = seededId('Cookbook');
  const everywhere: Href[] = [
    '/',
    `/wish/${id}`,
    `/edit/${id}`,
    `/person/${owner.id}`,
    `/person-wish/${id}`,
    `/person/${contact.id}`,
    '/people',
    '/reserved',
    '/me',
  ];
  for (const href of everywhere) {
    await act(async () => router.navigate(href));
    await look();
  }
  // And editing one.
  const editing: Href[] = [`/wish/${id}`, `/edit/${id}`];
  for (const href of editing) {
    await act(async () => router.navigate(href));
    await settle();
  }
  await press('button', 'Save');
  await look();
  expect(screen).toHavePathname(`/wish/${id}`);
  const asked = read.mock.calls.map(([ownerId]) => (ownerId === owner.id ? 'own' : 'theirs'));
  await app.unmount();
  jest.restoreAllMocks();
  return { seen, asked };
}

it('reads and asks the same with every wish reserved as with none', async () => {
  const reserved = await walk(true);
  const free = await walk(false);

  expect(reserved.asked).not.toContain('own');
  expect(reserved).toEqual(free);
});

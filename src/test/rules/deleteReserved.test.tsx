// The owner never learns that a wish is reserved: deleting one that is looks and behaves exactly
// as deleting any other.
import { screen, waitFor } from 'expo-router/testing-library';

import { mock } from '@/lib/api/mock/server';
import { i18n } from '@/lib/i18n';

import { words } from '../helpers/screenQueries';
import { freshApp, openApp, press, seededId } from '../helpers/setupScreens';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({ getPendingResultAsync: jest.fn(async () => null) }));

/** Everything the owner reads or hears on the way, with the wish's name taken out. */
async function deleteAsOwner(reserved: boolean) {
  freshApp();
  const id = seededId('Cookbook');
  if (!reserved) mock.db.reservations = mock.db.reservations.filter((r) => r.wish_id !== id);
  const app = await openApp(`/wish/${id}`);
  await screen.findByLabelText('Who can see this: Everyone');
  const seen = [words()];
  await press('button', 'Delete wish');
  seen.push(words());
  // Held, so the screen can be read while the delete is on its way.
  mock.delayMs = 50;
  await press('button', 'Delete');
  seen.push(words());
  await waitFor(() => expect(screen).toHavePathname('/'));
  await screen.findByRole('button', { name: /^Sofa/ });
  seen.push(words());
  expect(mock.db.wishes.some((w) => w.id === id)).toBe(false);
  await app.unmount();
  return seen;
}

describe('deleting a wish someone has reserved', () => {
  beforeAll(() => i18n.changeLanguage('en'));

  it('looks the same as deleting one that nobody has', async () => {
    const reserved = await deleteAsOwner(true);
    const free = await deleteAsOwner(false);

    expect(reserved).toEqual(free);
  });
});

// The owner never learns that a wish is reserved: deleting one that is looks and behaves exactly
// as deleting any other.
import { act, screen, waitFor } from 'expo-router/testing-library';

import * as connections from '@/lib/api/connections';
import * as listItems from '@/lib/api/listItems';
import * as listShares from '@/lib/api/listShares';
import * as lists from '@/lib/api/lists';
import { PEOPLE } from '@/lib/api/mock/seed';
import { mock } from '@/lib/api/mock/server';
import * as photos from '@/lib/api/photos';
import * as profiles from '@/lib/api/profiles';
import * as reservations from '@/lib/api/reservations';
import * as wishAudience from '@/lib/api/wishAudience';
import * as wishes from '@/lib/api/wishes';
import { i18n } from '@/lib/i18n';

import { words } from '../helpers/screenQueries';
import { freshApp, openApp, press, seededId } from '../helpers/setupScreens';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({ getPendingResultAsync: jest.fn(async () => null) }));

// Every module of src/lib/api/ a signed-in screen talks to.
const API = {
  connections,
  listItems,
  lists,
  listShares,
  photos,
  profiles,
  reservations,
  wishAudience,
  wishes,
};

/** What is asked of the server, in order. Ids differ between two seeds, so they are blanked. */
function watchRequests() {
  const asked: string[] = [];
  Object.entries(API).forEach(([file, module]) => {
    const api = module as Record<string, (...args: unknown[]) => unknown>;
    Object.entries(api).forEach(([name, real]) => {
      jest.spyOn(api, name).mockImplementation((...args) => {
        const sent = JSON.stringify(args).replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, 'id');
        asked.push(`${file}.${name} ${sent}`);
        return real(...args);
      });
    });
  });
  return asked;
}

/** Everything the owner reads or hears on the way, and everything the app asks. */
async function deleteAsOwner(reserved: boolean) {
  freshApp();
  const id = seededId('Cookbook');
  if (!reserved) mock.db.reservations = mock.db.reservations.filter((r) => r.wish_id !== id);
  const lamp = mock.db.wishes.find((w) => w.id === id)!;
  lamp.image_path = `${PEOPLE.owner.id}/cookbook.jpg`;
  mock.db.photos[lamp.image_path] = 'file:///cookbook.jpg';
  const asked = watchRequests();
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
  jest.restoreAllMocks();
  return { seen, asked };
}

/** What is on the screen once a delete that was walked away from has failed. */
async function failAfterLeaving(reserved: boolean) {
  freshApp();
  const id = seededId('Cookbook');
  if (!reserved) mock.db.reservations = mock.db.reservations.filter((r) => r.wish_id !== id);
  const app = await openApp(`/wish/${id}`);
  await screen.findByLabelText('Who can see this: Everyone');
  await press('button', 'Delete wish');
  mock.delayMs = 200;
  mock.network = 'offline';
  await press('button', 'Delete');
  await press('button', 'Back');
  await act(() => jest.advanceTimersByTimeAsync(600));
  const seen = words();
  await app.unmount();
  return seen;
}

describe('deleting a wish someone has reserved', () => {
  beforeAll(() => i18n.changeLanguage('en'));

  it('looks the same as deleting one that nobody has', async () => {
    const reserved = await deleteAsOwner(true);
    const free = await deleteAsOwner(false);

    expect(reserved.asked).toEqual(expect.arrayContaining(['wishes.deleteWish ["id"]']));
    expect(reserved).toEqual(free);
  });

  it('is told of the same way when it fails after the screen is left', async () => {
    const reserved = await failAfterLeaving(true);
    const free = await failAfterLeaving(false);

    expect(reserved).toContain('“Cookbook” could not be deleted.');
    expect(reserved).toEqual(free);
  });
});

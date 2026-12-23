// This phone's own edit, saved while a "Done" on "Who can see this?" is still on its way, waits for it. The
// last write of a sharing requires that nothing was written since it read, so an edit that went
// first would have the sharing refused, and the wish left as it was.
import { act } from '@testing-library/react-native';
import { router } from 'expo-router';
import { fireEvent, screen } from 'expo-router/testing-library';

import { PEOPLE } from '@/lib/api/mock/seed';
import { mock } from '@/lib/api/mock/server';
import * as wishes from '@/lib/api/wishes';
import { i18n } from '@/lib/i18n';

import { freshApp, openApp, press, pressSave, seededId } from '../helpers/setupScreens';
import { holdNextRead } from '../helpers/slowReads';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(async () => ({ granted: true })),
  launchCameraAsync: jest.fn(async () => ({
    canceled: false,
    assets: [{ uri: 'file:///camera.jpg' }],
  })),
  getPendingResultAsync: jest.fn(async () => null),
}));
jest.mock('@/lib/preparePhoto', () => ({ preparePhoto: async () => 'file:///small.jpg' }));

beforeAll(() => i18n.changeLanguage('en'));
beforeEach(freshApp);
afterEach(() => jest.restoreAllMocks());

const settle = () => act(() => jest.advanceTimersByTimeAsync(1000));
const wish = (id: string) => mock.db.wishes.find((w) => w.id === id)!;

async function choose(name: RegExp) {
  await settle();
  await fireEvent.press(screen.getByRole('radio', { name }));
}

/** "Only me" for "Cookbook", with its last write held, and the sheet closed again. */
async function hideCookbook() {
  const id = seededId('Cookbook');
  await openApp('/');
  await fireEvent.press(await screen.findByRole('button', { name: /^Who can see “Cookbook”: / }));
  await choose(/^Only me,/);
  const write = holdNextRead(wishes, 'updateWish');
  await press('button', 'Done');
  await settle();
  expect(write.started()).toBe(true);
  await press('button', 'Close');
  return { id, write };
}

async function rename(id: string, title: string) {
  await act(async () => router.push(`/edit/${id}`));
  await fireEvent.changeText(await screen.findByLabelText('Title'), title);
  await press('button', 'Save');
  await settle();
}

it('keeps a wish hidden when it is renamed while that is being saved', async () => {
  const { id, write } = await hideCookbook();

  await rename(id, 'Baking book');
  await act(async () => write.arrive());
  await settle();

  expect(wish(id)).toMatchObject({ audience: 'only_me', title: 'Baking book' });
  expect(screen.queryByText(/could not be saved/)).toBeNull();
});

it('keeps the choice for a new wish that is saved while it is on its way', async () => {
  await openApp('/add');
  await screen.findByLabelText('Title');
  await settle();
  await fireEvent.press(screen.getByLabelText(/^Who can see this: /));
  await choose(/^Same as the lists,/);
  const write = holdNextRead(wishes, 'updateWish');
  await press('button', 'Done');
  await settle();
  expect(write.started()).toBe(true);
  await press('button', 'Close');
  await fireEvent.changeText(screen.getByLabelText('Title'), 'Kite');

  await pressSave();
  await settle();
  await act(async () => write.arrive());
  await settle();

  expect(mock.db.wishes.at(-1)).toMatchObject({ audience: 'lists', title: 'Kite' });
});

it('does not hold up the edit of another wish', async () => {
  const { id, write } = await hideCookbook();
  const other = seededId('Sofa');

  await rename(other, 'Couch');

  expect(wish(other).title).toBe('Couch');
  await act(async () => write.arrive());
  await settle();
  expect(wish(id).audience).toBe('only_me');
});

it('writes no waiting rename once the person has logged out', async () => {
  const { id, write } = await hideCookbook();
  await rename(id, 'Baking book');

  await act(async () => router.dismissTo('/me'));
  await press('button', 'Log out');
  await settle();
  mock.userId = PEOPLE.contact.id;
  await act(async () => write.arrive());
  await settle();

  expect(wish(id).title).toBe('Cookbook');
});

// The first-time hint: new wishes are private, and how to share.
import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import Storage from 'expo-sqlite/kv-store';

import { ApiError } from '@/lib/api/errors';
import * as lists from '@/lib/api/lists';
import { PEOPLE } from '@/lib/api/mock/seed';
import { mock } from '@/lib/api/mock/server';
import { i18n } from '@/lib/i18n';
import { resetSettings } from '@/lib/settings';

import { button, openAs } from '../helpers/screenQueries';
import { freshApp, openApp, press } from '../helpers/setupScreens';
import { holdNextRead } from '../helpers/slowReads';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({ getPendingResultAsync: jest.fn(async () => null) }));

const HINT = /^A new wish is private:/;
const { stranger: dan } = PEOPLE;

beforeAll(() => i18n.changeLanguage('en'));
beforeEach(() => {
  freshApp();
  Storage.clearSync();
  resetSettings();
});
afterEach(() => jest.restoreAllMocks());

it('tells someone who shares nothing, and opens the sharing of "All"', async () => {
  await openAs(dan, '/');
  expect(await screen.findByText(HINT)).toBeOnTheScreen();

  await press('button', 'Share “All”');

  expect(await screen.findByRole('header', { name: 'Share “All”' })).toBeOnTheScreen();
  expect(screen.queryByText(HINT)).toBeNull();
});

it('is shown no more after "Got it", also after a new start', async () => {
  await openAs(dan, '/');
  await screen.findByText(HINT);

  await press('button', 'Got it');

  expect(screen.queryByText(HINT)).toBeNull();
  resetSettings();
  await screen.findByText('Tent');
  expect(screen.queryByText(HINT)).toBeNull();
});

it('is never shown to someone who shares a list', async () => {
  await openApp('/');
  await screen.findByText('Only you can see this');

  expect(screen.queryByText(HINT)).toBeNull();
});

it('waits for the first wish', async () => {
  mock.db.wishes = mock.db.wishes.filter((w) => w.owner_id !== dan.id);
  await openAs(dan, '/');
  await screen.findByText('Your first wish');

  expect(screen.queryByText(HINT)).toBeNull();
});

it('claims nothing while the lists are being read again', async () => {
  await openAs(dan, '/');
  await screen.findByText(HINT);
  holdNextRead(lists, 'fetchLists');

  // The sheet reads the lists again as it opens.
  await press('button', 'Share');

  await waitFor(() => expect(screen.queryByText(HINT)).toBeNull());
});

it('claims nothing when the lists cannot be read again', async () => {
  await openAs(dan, '/');
  await screen.findByText(HINT);
  jest.spyOn(lists, 'fetchLists').mockRejectedValue(new ApiError('network'));
  await press('button', 'New category');
  await fireEvent.changeText(screen.getByLabelText('Name'), 'Kitchen');
  await waitFor(() => expect(button('Save')).toBeEnabled());

  await press('button', 'Save');

  await waitFor(() => expect(screen.queryByText(HINT)).toBeNull());
});

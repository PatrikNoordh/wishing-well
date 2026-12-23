// The first-time hint: new wishes are private, and how to share.
import { act } from '@testing-library/react-native';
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
  await screen.findByText('Sofa');

  expect(screen.queryByText(HINT)).toBeNull();
});

it('waits for the first wish', async () => {
  mock.db.wishes = mock.db.wishes.filter((w) => w.owner_id !== dan.id);
  await openAs(dan, '/');
  await screen.findByText('Your first wish');

  expect(screen.queryByText(HINT)).toBeNull();
});

// It keeps its place, so the wishes under it do not move, and says nothing meanwhile.
const card = () => screen.getByTestId('sharing-hint', { includeHiddenElements: true });
const unsaid = () => {
  expect(card()).toHaveStyle({ opacity: 0 });
  expect(card().props['aria-hidden']).toBe(true);
};

it('says nothing while the lists are being read again, and keeps its place', async () => {
  await openAs(dan, '/');
  await screen.findByText(HINT);
  const read = holdNextRead(lists, 'fetchLists');

  // The sheet reads the lists again as it opens.
  await press('button', 'Share');

  await waitFor(unsaid);
  await act(() => read.arrive());
  await waitFor(() => expect(card()).toHaveStyle({ opacity: 1 }));
});

it('says nothing while a list is being written', async () => {
  await openAs(dan, '/');
  await screen.findByText(HINT);
  await press('button', 'New category');
  await fireEvent.changeText(screen.getByLabelText('Name'), 'Kitchen');
  await waitFor(() => expect(button('Save')).toBeEnabled());
  const write = holdNextRead(lists, 'createList');

  await press('button', 'Save');
  await act(() => jest.advanceTimersByTimeAsync(1000));

  expect(write.started()).toBe(true);
  unsaid();
  await act(() => write.arrive());
});

it('is shown on "All" only', async () => {
  const id = '00000000-0000-4000-8000-999999999999';
  mock.db.lists.push({
    id,
    owner_id: dan.id,
    is_main: false,
    title: 'Trips',
    share: 'private',
    created_at: '',
    updated_at: '',
  });
  const tent = mock.db.wishes.find((w) => w.title === 'Tent')!;
  mock.db.list_items.push({ list_id: id, wish_id: tent.id, created_at: '' });

  await openAs(dan, `/?category=${id}`);
  await screen.findByRole('header', { name: 'Trips' });
  await screen.findByText('Tent');

  expect(screen.queryByText(HINT)).toBeNull();
});

it('claims nothing when the lists cannot be read again', async () => {
  await openAs(dan, '/');
  await screen.findByText(HINT);
  jest.spyOn(lists, 'fetchLists').mockRejectedValue(new ApiError('network'));
  await press('button', 'New category');
  await fireEvent.changeText(screen.getByLabelText('Name'), 'Kitchen');
  await waitFor(() => expect(button('Save')).toBeEnabled());

  await press('button', 'Save');

  await act(() => jest.advanceTimersByTimeAsync(1000));
  expect(screen.queryByTestId('sharing-hint', { includeHiddenElements: true })).toBeNull();
});

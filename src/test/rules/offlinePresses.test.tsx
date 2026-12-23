// A press on a sharing sheet, or "Save" on a wish, which takes turns with its sharing, without
// network: it is said at once that it was not done, and
// nothing is sent when the network is back, whether or not the sheet is still open.
import { act } from '@testing-library/react-native';
import { onlineManager } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { fireEvent, screen } from 'expo-router/testing-library';
import { Share } from 'react-native';

import { mock } from '@/lib/api/mock/server';
import { i18n } from '@/lib/i18n';

import { freshApp, listId, openApp, seededId } from '../helpers/setupScreens';
import { settle } from '../helpers/twoPhones';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({ getPendingResultAsync: jest.fn(async () => null) }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));

beforeAll(() => i18n.changeLanguage('en'));
beforeEach(() => {
  freshApp();
  jest.mocked(Clipboard.setStringAsync).mockClear();
  jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
});
afterEach(() => {
  jest.restoreAllMocks();
  onlineManager.setOnline(true);
});

const press = async (role: 'button' | 'radio', name: string | RegExp) => {
  await fireEvent.press(screen.getAllByRole(role, { name }).at(-1)!);
  await settle();
};

async function openListSheet() {
  await openApp(`/?category=${listId('Birthday')}`);
  await fireEvent.press(await screen.findByRole('button', { name: 'Share' }));
  await settle();
}

async function openWishSheet() {
  await openApp(`/wish/${seededId('Cookbook')}`);
  await fireEvent.press(await screen.findByRole('button', { name: 'Who can see this?' }));
  await settle();
}

async function openEdit() {
  await openApp(`/edit/${seededId('Cookbook')}`);
  await fireEvent.changeText(await screen.findByLabelText('Title'), 'Baking book');
}

const PRESSES = {
  'Copy link': {
    open: openListSheet,
    act: () => press('button', 'Copy link'),
    said: /was not copied\. No network/,
  },
  Share: {
    open: openListSheet,
    act: () => press('button', 'Share the link to “Birthday”'),
    said: /was not shared\. No network/,
  },
  'New link': {
    open: openListSheet,
    act: async () => {
      await press('button', 'New link');
      await press('button', 'New link');
    },
    said: /A new link for “Birthday” was not made\. No network/,
  },
  '"Done" on a list': {
    open: openListSheet,
    act: async () => {
      await press('radio', /^Only me,/);
      await press('button', 'Done');
      await press('button', 'Stop the link');
    },
    said: /Who sees “Birthday” could not be saved\. No network/,
  },
  '"Done" on a wish': {
    open: openWishSheet,
    act: async () => {
      await press('radio', /^Only me/);
      await press('button', 'Done');
    },
    said: /could not be saved\. No network/,
  },
  '"Save" on a wish': {
    open: openEdit,
    act: () => press('button', 'Save'),
    said: /No network/,
  },
};

const written = () =>
  JSON.stringify([mock.db.lists, mock.db.list_links, mock.db.wishes, mock.db.wish_audience]);

describe.each(Object.keys(PRESSES) as (keyof typeof PRESSES)[])('%s without network', (name) => {
  it.each(['open', 'closed'])(
    'is said at once, and nothing follows, with its sheet or screen then %s',
    async (sheet) => {
      const { open, act: make, said } = PRESSES[name];
      await open();
      const before = written();
      await act(async () => {
        onlineManager.setOnline(false);
        mock.network = 'offline';
      });

      await make();

      expect(screen.getByText(said)).toBeOnTheScreen();
      if (sheet === 'closed') {
        await press('button', name === '"Save" on a wish' ? 'Back' : 'Close');
      }
      await act(async () => {
        mock.network = 'online';
        onlineManager.setOnline(true);
      });
      await settle();
      await settle();

      expect(written()).toBe(before);
      expect(Clipboard.setStringAsync).not.toHaveBeenCalled();
      expect(Share.share).not.toHaveBeenCalled();
    },
  );
});

// Me: who I am, the two settings and what they change, and the way out.
import { act, waitFor } from '@testing-library/react-native';
import { useLocales } from 'expo-localization';
import Storage from 'expo-sqlite/kv-store';
import { fireEvent, screen } from 'expo-router/testing-library';
import { Appearance } from 'react-native';

import { PEOPLE } from '@/lib/api/mock/seed';
import { mock, setMockNetwork } from '@/lib/api/mock/server';
import { i18n } from '@/lib/i18n';
import sv from '@/locales/sv.json';
import { resetSettings } from '@/lib/settings';

import { freshApp, openApp, press } from '../helpers/setupScreens';

// Jest has no app.json of its own.
jest.mock('expo-constants', () => {
  const { default: constants } = jest.requireActual('expo-constants');
  return {
    __esModule: true,
    default: { ...constants, expoConfig: { ...constants.expoConfig, version: '1.2.3' } },
  };
});
jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({ getPendingResultAsync: jest.fn(async () => null) }));
jest.mock('expo-localization', () => ({
  getLocales: jest.fn(() => [{ languageCode: 'en' }]),
  useLocales: jest.fn(() => [{ languageCode: 'en' }]),
}));

let setColorScheme: jest.SpyInstance;

const phoneSpeaks = (languageCode: string) =>
  jest
    .mocked(useLocales)
    .mockReturnValue([{ languageCode }] as unknown as ReturnType<typeof useLocales>);

beforeEach(async () => {
  freshApp();
  Storage.clearSync();
  phoneSpeaks('en');
  resetSettings();
  await i18n.changeLanguage('en');
  setColorScheme = jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
  Object.assign(globalThis, { __DEV__: true });
});

const chip = (name: string, index = 0) => screen.getAllByRole('button', { name })[index];
const openMe = () => openApp('/me');
// What the next start of the app does: nothing is left but what the phone stored.
async function restart() {
  await screen.unmount();
  resetSettings();
  await i18n.changeLanguage('en');
  setColorScheme.mockClear();
}

describe('Me', () => {
  it('shows my name, birthday, the settings, the version and the ways out', async () => {
    await openMe();

    expect(await screen.findByText('Anna')).toBeOnTheScreen();
    expect(screen.getByText('14 March 1992')).toBeOnTheScreen();
    for (const name of ['Language', 'Theme']) {
      expect(screen.getByRole('header', { name })).toBeOnTheScreen();
    }
    expect(screen.getByText('Version 1.2.3')).toBeOnTheScreen();
    for (const name of ['Log out', 'Delete my account', 'Developer screen']) {
      expect(screen.getByRole('button', { name })).toBeOnTheScreen();
    }
    expect(chip('Follow the phone', 0)).toBeSelected();
    expect(chip('Follow the phone', 1)).toBeSelected();
  });

  it('has a way to the developer screen, in development builds only', async () => {
    await openMe();
    await screen.findByText('Anna');
    await press('button', 'Developer screen');
    expect(screen).toHavePathname('/developer');
    await press('button', 'Back');

    Object.assign(globalThis, { __DEV__: false });
    // A press draws the screen again.
    await fireEvent.press(chip('Dark'));

    expect(screen.queryByRole('button', { name: 'Developer screen' })).toBeNull();
  });

  it.each([
    ['1904-02-29', '29 February'],
    [null, 'No birthday added.'],
  ])('shows the birthday %s as %s', async (birthday, shown) => {
    mock.db.profiles.find((p) => p.id === PEOPLE.owner.id)!.birthday = birthday;

    await openMe();

    expect(await screen.findByText(shown)).toBeOnTheScreen();
  });

  it('is loading until the profile has arrived', async () => {
    mock.delayMs = 50;
    await openMe();

    expect(screen.getByRole('progressbar', { name: 'Loading' })).toBeOnTheScreen();
    expect(await screen.findByText('Anna')).toBeOnTheScreen();
  });

  it('keeps the settings and the way out when the profile cannot be read', async () => {
    setMockNetwork('offline');
    await openMe();
    expect(
      await screen.findByText('No network. Check the connection and try again.'),
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Log out' })).toBeOnTheScreen();
    await fireEvent.press(chip('Swedish'));
    expect(screen.getByRole('button', { name: 'Logga ut' })).toBeOnTheScreen();

    setMockNetwork('online');
    await press('button', sv.actions.retry);

    expect(await screen.findByText('Anna')).toBeOnTheScreen();
  });

  it('asks before deleting, and says honestly that it cannot yet', async () => {
    await openMe();
    await screen.findByText('Anna');
    await press('button', 'Delete my account');
    expect(screen.getByRole('header', { name: 'Delete your account?' })).toBeOnTheScreen();
    expect(screen.getByText(/Your wishes and photos.*cannot be undone/)).toBeOnTheScreen();

    await press('button', 'Cancel');
    expect(screen.queryByRole('header', { name: 'Delete your account?' })).toBeNull();
    expect(screen.queryByText(/not built yet/)).toBeNull();

    await press('button', 'Delete my account');
    // The one behind, on the screen, comes first.
    await fireEvent.press(chip('Delete my account', 1));

    expect(screen.getByText(/Nothing was deleted/)).toBeOnTheScreen();
    expect(mock.db.profiles).toHaveLength(4);
    expect(mock.userId).toBe(PEOPLE.owner.id);
  });
});

describe('the delete question', () => {
  // The Android back button.
  it('is cancelled by the back button', async () => {
    await openMe();
    await screen.findByText('Anna');
    await press('button', 'Delete my account');
    const [modal] = screen.container.queryAll((node) => node.type === 'Modal');

    await fireEvent(modal, 'requestClose');

    expect(screen.queryByRole('header', { name: 'Delete your account?' })).toBeNull();
    expect(screen.queryByText(/not built yet/)).toBeNull();
  });
});

describe('the language', () => {
  it('changes the app at once and is still there at the next start', async () => {
    await openMe();

    await fireEvent.press(chip('Swedish'));

    expect(screen.getByRole('header', { name: 'Jag' })).toBeOnTheScreen();
    expect(screen.getByRole('tab', { name: 'Folk' })).toBeOnTheScreen();
    expect(Storage.getItemSync('language')).toBe('sv');

    await restart();
    await openMe();
    expect(screen.getByRole('header', { name: 'Jag' })).toBeOnTheScreen();
  });

  it('wins over the phone, until the phone is followed again', async () => {
    phoneSpeaks('sv');
    await openMe();
    await fireEvent.press(chip('Engelska'));
    expect(screen.getByRole('header', { name: 'Me' })).toBeOnTheScreen();

    await fireEvent.press(chip('Follow the phone'));

    expect(screen.getByRole('header', { name: 'Jag' })).toBeOnTheScreen();
  });

  it('also holds on the sign-in screen', async () => {
    Storage.setItemSync('language', 'sv');
    mock.userId = null;

    await openApp();

    expect(screen.getByRole('button', { name: 'Skicka kod' })).toBeOnTheScreen();
  });
});

describe('the theme', () => {
  it.each([
    ['Light', 'light'],
    ['Dark', 'dark'],
  ])('%s is applied at once and at the next start', async (name, scheme) => {
    await openMe();

    await fireEvent.press(chip(name));

    expect(setColorScheme).toHaveBeenLastCalledWith(scheme);
    expect(Storage.getItemSync('theme')).toBe(scheme);

    await restart();
    await openApp();
    expect(setColorScheme).toHaveBeenLastCalledWith(scheme);
  });

  it('can follow the phone again', async () => {
    Storage.setItemSync('theme', 'dark');
    await openMe();

    await fireEvent.press(chip('Follow the phone', 1));

    expect(setColorScheme).toHaveBeenLastCalledWith('unspecified');
  });

  it('comes back when the developer screen, which tries others, is left', async () => {
    Storage.setItemSync('theme', 'dark');
    await openMe();
    await screen.findByText('Anna');
    await press('button', 'Developer screen');
    await press('button', 'Light');
    expect(setColorScheme).toHaveBeenLastCalledWith('light');

    await press('button', 'Back');
    await act(async () => {});

    await waitFor(() => expect(setColorScheme).toHaveBeenLastCalledWith('dark'));
  });
});

describe('a setting the phone cannot keep or give back', () => {
  it('follows the phone when what is stored is not a choice', async () => {
    Storage.setItemSync('language', 'xx');
    Storage.setItemSync('theme', '');

    await openMe();

    expect(screen.getByRole('header', { name: 'Me' })).toBeOnTheScreen();
    expect(setColorScheme).toHaveBeenLastCalledWith('unspecified');
  });

  it('still starts when the store cannot be read', async () => {
    jest.spyOn(Storage, 'getItemSync').mockImplementation(() => {
      throw new Error('database disk image is malformed');
    });

    await openMe();

    expect(await screen.findByText('Anna')).toBeOnTheScreen();
    expect(chip('Follow the phone', 0)).toBeSelected();
  });

  it('applies a choice that cannot be saved, and says that it will not last', async () => {
    jest.spyOn(Storage, 'setItemSync').mockImplementation(() => {
      throw new Error('disk full');
    });
    await openMe();

    await fireEvent.press(chip('Dark'));

    expect(setColorScheme).toHaveBeenLastCalledWith('dark');
    expect(screen.getByText(/could not be saved/)).toBeOnTheScreen();
  });
});

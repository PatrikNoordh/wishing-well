// What a new person is shown between their name and the camera, once.
import { fireEvent, waitFor } from '@testing-library/react-native';
import * as ImagePicker from 'expo-image-picker';
import { act } from 'react';
import { router } from 'expo-router';
import { screen } from 'expo-router/testing-library';

import { SEED_CODES } from '@/lib/api/mock/seed';
import { i18n } from '@/lib/i18n';

import { openApp, press } from '../helpers/setupScreens';
import {
  NEW_ADDRESS,
  finishOnboarding,
  freshSignedOutApp,
  myWishes,
  onboarding,
  signIn,
} from '../helpers/signInSteps';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({
  getPendingResultAsync: jest.fn(async () => null),
  requestCameraPermissionsAsync: jest.fn(async () => ({ granted: true })),
  launchCameraAsync: jest.fn(async () => ({ canceled: true, assets: null })),
  launchImageLibraryAsync: jest.fn(),
}));

const picker = jest.mocked(ImagePicker);

beforeAll(() => i18n.changeLanguage('en'));
beforeEach(freshSignedOutApp);

const welcome = () => screen.findByRole('header', { name: 'Welcome to Wishing Well' });

async function arrive() {
  await openApp();
  await signIn(NEW_ADDRESS);
  await finishOnboarding();
  await welcome();
}

async function logOutAndSignInAgain() {
  await act(async () => router.navigate('/me'));
  await press('button', 'Log out');
  await screen.findByRole('button', { name: 'Send code' });
  await signIn(NEW_ADDRESS);
}

describe('the welcome', () => {
  it('says what the app does and who sees what, before any camera', async () => {
    await arrive();

    expect(screen).toHavePathname('/welcome');
    expect(screen.getByText(/it lands on your list/)).toBeOnTheScreen();
    expect(
      screen.getByText('Anyone who can see one of your lists also sees your name and birthday.'),
    ).toBeOnTheScreen();
    // Said on the screen before.
    expect(screen.queryByText(/private until|Your contacts see/)).toBeNull();
    expect(screen.getByText(/You never see that/)).toBeOnTheScreen();
    expect(picker.requestCameraPermissionsAsync).not.toHaveBeenCalled();
  });

  it('ends at the camera, once, also when pressed twice', async () => {
    await arrive();
    const button = screen.getByRole('button', { name: 'Snap something' });

    await act(async () => {
      void fireEvent.press(button);
      void fireEvent.press(button);
    });
    await waitFor(() => expect(screen).toHavePathname('/add'));
    await act(() => jest.advanceTimersByTimeAsync(500));
    expect(picker.launchCameraAsync).toHaveBeenCalledTimes(1);

    await act(async () => router.back());
    expect(screen).toHavePathname('/');
    expect(screen.queryByRole('header', { name: 'Welcome to Wishing Well' })).toBeNull();
  });

  it('can be skipped, which leads to my wishes and asks for no camera', async () => {
    await arrive();

    await press('button', 'Skip');

    expect(await myWishes()).toBeOnTheScreen();
    expect(screen).toHavePathname('/');
    expect(picker.requestCameraPermissionsAsync).not.toHaveBeenCalled();
  });

  it('is left by going back, and is not there to go back to', async () => {
    await arrive();

    await act(async () => router.back());

    expect(screen).toHavePathname('/');
    expect(router.canGoBack()).toBe(false);
  });

  it('is not shown again after logging out and in', async () => {
    await arrive();
    await press('button', 'Skip');
    await myWishes();

    await logOutAndSignInAgain();

    expect(await myWishes()).toBeOnTheScreen();
    expect(screen).toHavePathname('/');
  });

  it('is not shown to the next person, who has a name already', async () => {
    await openApp();
    await signIn(NEW_ADDRESS);
    await onboarding();
    await press('button', 'Log out');
    await screen.findByRole('button', { name: 'Send code' });

    await signIn('anna@example.com');

    expect(await myWishes()).toBeOnTheScreen();
    expect(screen).toHavePathname('/');
  });

  it.each([
    ['a list', `/l/${SEED_CODES.birthdayLink}`],
    ['an invite', `/invite/${SEED_CODES.inviteFromOwner}`],
  ])('makes way for %s link, which is what the person came for', async (_kind, path) => {
    await openApp(path);
    await signIn(NEW_ADDRESS);

    await finishOnboarding();

    await waitFor(() => expect(screen).toHavePathname(path));
    expect(screen.queryByRole('header', { name: 'Welcome to Wishing Well' })).toBeNull();
  });
});

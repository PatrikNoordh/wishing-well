// The first sign-in: the name, the birthday and on to the camera.
import { act, waitFor } from '@testing-library/react-native';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { screen } from 'expo-router/testing-library';
import { StyleSheet, type ScaledSize, type ViewStyle } from 'react-native';

import { mock, setMockNetwork } from '@/lib/api/mock/server';
import { mockUserId } from '@/lib/api/mock/signIn';
import * as profiles from '@/lib/api/profiles';
import { i18n } from '@/lib/i18n';

import { openApp, press } from '../helpers/setupScreens';
import {
  NEW_ADDRESS,
  finishOnboarding,
  freshSignedOutApp,
  onboarding,
  signIn,
  type,
} from '../helpers/signInSteps';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({
  getPendingResultAsync: jest.fn(async () => null),
  requestCameraPermissionsAsync: jest.fn(async () => ({ granted: true })),
  launchCameraAsync: jest.fn(async () => ({ canceled: true, assets: null })),
  launchImageLibraryAsync: jest.fn(),
}));

// The module behind `useWindowDimensions`, to stand in for a small screen.
const dimensions = jest.requireActual<{ default: () => ScaledSize }>(
  'react-native/Libraries/Utilities/useWindowDimensions',
);

const picker = jest.mocked(ImagePicker);

beforeAll(() => i18n.changeLanguage('en'));
beforeEach(freshSignedOutApp);

describe('the first sign-in', () => {
  it('asks for a name, saves it, and goes on to the welcome and the camera', async () => {
    await openApp();
    await signIn(NEW_ADDRESS);
    expect(await onboarding()).toBeOnTheScreen();
    expect(screen).toHavePathname('/onboarding');
    expect(
      screen.getByText(
        'Your wishes are yours alone until you choose to share them. Your contacts see your name and birthday.',
      ),
    ).toBeOnTheScreen();

    await finishOnboarding('  Eve  ');

    await waitFor(() => expect(screen).toHavePathname('/welcome'));
    await press('button', 'Snap something');
    await waitFor(() => expect(picker.launchCameraAsync).toHaveBeenCalledTimes(1));
    expect(screen).toHavePathname('/add');
    const eve = mock.db.profiles.find((p) => p.id === mockUserId(NEW_ADDRESS));
    expect(eve).toMatchObject({ display_name: 'Eve', birthday: null });
  });

  it('keeps no email address anywhere in the store', async () => {
    await openApp();
    await signIn(NEW_ADDRESS);
    await finishOnboarding();

    await waitFor(() => expect(screen).toHavePathname('/welcome'));
    expect(JSON.stringify(mock.db)).not.toContain('@');
  });

  it('does not go on without a name, or with a day that does not exist', async () => {
    await openApp();
    await signIn(NEW_ADDRESS);
    await onboarding();
    const update = jest.spyOn(profiles, 'updateProfile');
    await type('Name', '   ');
    await press('button', 'Continue');
    expect(screen.getByText('Write your name.')).toBeOnTheScreen();
    expect(update).not.toHaveBeenCalled();
    await type('Day', '31');
    await type('Month', '4');

    await press('button', 'Continue');

    expect(screen.getByText('Write your name.')).toBeOnTheScreen();
    expect(screen.getByText(/Write a day and a month that exist/)).toBeOnTheScreen();
    expect(screen).toHavePathname('/onboarding');
  });

  it.each(['eve@example.com', 'Eve <eve@example.com>'])(
    'takes no email address as the name: %s',
    async (name) => {
      await openApp();
      await signIn(NEW_ADDRESS);
      await onboarding();
      const update = jest.spyOn(profiles, 'updateProfile');
      await type('Name', name);

      await press('button', 'Continue');

      expect(screen.getByText(/not an email address/)).toBeOnTheScreen();
      expect(update).not.toHaveBeenCalled();
      expect(screen).toHavePathname('/onboarding');
    },
  );

  const dayMessage = /Write a day and a month that exist/;
  const yearMessage = /Check the year: four digits, from 1905/;

  it.each([
    ['14', '3', '90', yearMessage, dayMessage],
    ['14', '3', '1899', yearMessage, dayMessage],
    ['14', '3', '2027', yearMessage, dayMessage],
    ['29', '2', '1991', yearMessage, dayMessage],
    ['31', '4', '90', dayMessage, yearMessage],
    ['', '', '1990', dayMessage, yearMessage],
  ])('says what is wrong with %j/%j %j', async (day, month, year, shown, hidden) => {
    await openApp();
    await signIn(NEW_ADDRESS);
    await onboarding();
    await type('Name', 'Eve');
    await type('Day', day);
    await type('Month', month);
    await type('Year (optional)', year);

    await press('button', 'Continue');

    expect(screen.getByText(shown)).toBeOnTheScreen();
    expect(screen.queryByText(hidden)).toBeNull();
    expect(screen).toHavePathname('/onboarding');
  });

  it.each([
    [1, 'row'],
    [2, 'column'],
  ])('puts the birthday fields so they fit at font scale %i', async (fontScale, direction) => {
    const size = jest
      .spyOn(dimensions, 'default')
      .mockReturnValue({ width: 360, height: 800, scale: 1, fontScale });
    await openApp();
    await signIn(NEW_ADDRESS);
    await onboarding();

    const style: ViewStyle = StyleSheet.flatten(screen.getByTestId('birthday').props.style);
    size.mockRestore();
    expect(style.flexDirection).toBe(direction);
  });

  it.each([
    ['29', '2', '', '1904-02-29'],
    ['3', '1', '1990', '1990-01-03'],
  ])('saves the birthday %s/%s %s', async (day, month, year, saved) => {
    await openApp();
    await signIn(NEW_ADDRESS);
    await onboarding();
    await type('Name', 'Eve');
    await type('Day', day);
    await type('Month', month);
    await type('Year (optional)', year);

    await press('button', 'Continue');

    await waitFor(() => expect(screen).toHavePathname('/welcome'));
    expect(mock.db.profiles.at(-1)?.birthday).toBe(saved);
  });

  it('says when the name could not be saved, and saves it on the next press', async () => {
    await openApp();
    await signIn(NEW_ADDRESS);
    await onboarding();
    await type('Name', 'Eve');
    setMockNetwork('failing');
    await press('button', 'Continue');
    expect(await screen.findByText('Something went wrong. Try again.')).toBeOnTheScreen();
    expect(screen).toHavePathname('/onboarding');

    setMockNetwork('online');
    await press('button', 'Continue');

    await waitFor(() => expect(screen).toHavePathname('/welcome'));
  });

  it('can be left by logging out, and reaches no other screen before', async () => {
    await openApp();
    await signIn(NEW_ADDRESS);
    await onboarding();

    await act(async () => router.navigate('/people'));
    expect(screen).toHavePathname('/onboarding');
    await act(async () => router.navigate('/welcome'));
    expect(screen).toHavePathname('/onboarding');

    await press('button', 'Log out');
    expect(await screen.findByRole('button', { name: 'Send code' })).toBeOnTheScreen();
  });
});

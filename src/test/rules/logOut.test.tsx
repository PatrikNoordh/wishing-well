// After a log out the last person's screens and data are gone.
import { act } from '@testing-library/react-native';
import { router } from 'expo-router';
import { screen } from 'expo-router/testing-library';

import { PEOPLE } from '@/lib/api/mock/seed';
import { mock } from '@/lib/api/mock/server';
import { i18n } from '@/lib/i18n';

import { openApp, press } from '../helpers/setupScreens';
import { freshSignedOutApp, myWishes, signIn } from '../helpers/signInSteps';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({
  getPendingResultAsync: jest.fn(async () => null),
  requestCameraPermissionsAsync: jest.fn(async () => ({ granted: true })),
  launchCameraAsync: jest.fn(async () => ({ canceled: true, assets: null })),
  launchImageLibraryAsync: jest.fn(),
}));

const { owner, contact } = PEOPLE;

beforeAll(() => i18n.changeLanguage('en'));
beforeEach(freshSignedOutApp);

describe('logging out', () => {
  beforeEach(() => {
    mock.userId = owner.id;
  });

  async function logOut() {
    await press('tab', 'Me');
    await press('button', 'Log out');
    await screen.findByRole('button', { name: 'Send code' });
  }

  it('leaves the sign-in screen, with no way back', async () => {
    await openApp();
    await screen.findByText('Sofa');

    await logOut();

    expect(mock.userId).toBeNull();
    expect(screen).toHavePathname('/sign-in');
    expect(router.canGoBack()).toBe(false);
    await act(async () => router.navigate('/reserved'));
    expect(screen).toHavePathname('/sign-in');
  });

  it("shows the next person nothing of the last one's", async () => {
    await openApp();
    await screen.findByText('Sofa');
    await logOut();
    mock.delayMs = 50;

    await signIn('bo@example.com');

    expect(await myWishes()).toBeOnTheScreen();
    expect(screen).toHavePathname('/');
    expect(screen.queryByText('Sofa')).toBeNull();
    expect(await screen.findByText('Running shoes')).toBeOnTheScreen();
    expect(screen.queryByText('Sofa')).toBeNull();
    expect(mock.userId).toBe(contact.id);
  });

  it("drops the last person's answer when it comes late", async () => {
    mock.delayMs = 100;
    await openApp();
    await press('tab', 'Me');
    // The owner's wishes are still on their way.
    await press('button', 'Log out');
    mock.delayMs = 0;
    await signIn('dan@example.com');
    expect(await screen.findByText('Tent')).toBeOnTheScreen();

    await act(() => jest.advanceTimersByTimeAsync(150));

    expect(screen.getByText('Tent')).toBeOnTheScreen();
    expect(screen.queryByText('Sofa')).toBeNull();
  });
});

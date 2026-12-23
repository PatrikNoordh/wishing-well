// A link opened while signed out waits for whoever signs in, and for no one after.
import { act } from '@testing-library/react-native';
import * as ImagePicker from 'expo-image-picker';
import { router, type Href } from 'expo-router';
import { screen } from 'expo-router/testing-library';

import { redirectSystemPath } from '@/app/+native-intent';
import { PEOPLE, SEED_CODES } from '@/lib/api/mock/seed';
import { mock } from '@/lib/api/mock/server';
import { mockUserId } from '@/lib/api/mock/signIn';
import { i18n } from '@/lib/i18n';

import { openApp, press } from '../helpers/setupScreens';
import {
  NEW_ADDRESS,
  askForCode,
  finishOnboarding,
  freshSignedOutApp,
  myWishes,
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

const picker = jest.mocked(ImagePicker);
const { stranger } = PEOPLE;

beforeAll(() => i18n.changeLanguage('en'));
beforeEach(freshSignedOutApp);

describe('a link opened while signed out', () => {
  // The test renderer keeps only the path of an address. The phone hands the whole of it to
  // +native-intent, which afterSignIn.test.ts covers.
  const invite = `/invite/${SEED_CODES.inviteFromOwner}`;
  const listLink = `/l/${SEED_CODES.birthdayLink}`;
  const access = () => mock.db.list_link_access.map((row) => row.user_id);

  it('opens the invite for whoever then signs in, and accepts nothing by itself', async () => {
    await openApp(invite);
    expect(screen).toHavePathname('/sign-in');

    await signIn('dan@example.com');

    expect(await screen.findByText('Anna wants to add you as a contact.')).toBeOnTheScreen();
    expect(mock.db.connections).toHaveLength(2);
  });

  it('records the list link for the person who signed in, and no one before that', async () => {
    await openApp(listLink);
    expect(access()).toEqual([]);

    await signIn('dan@example.com');

    expect(await screen.findByText('Coffee grinder')).toBeOnTheScreen();
    expect(access()).toEqual([stranger.id]);
  });

  it('waits until a new person has given a name, and then skips the camera', async () => {
    await openApp(listLink);
    await signIn(NEW_ADDRESS);
    await onboarding();
    expect(access()).toEqual([]);

    await finishOnboarding();

    expect(await screen.findByText('Coffee grinder')).toBeOnTheScreen();
    expect(picker.launchCameraAsync).not.toHaveBeenCalled();
    expect(access()).toEqual([mockUserId(NEW_ADDRESS)]);
  });

  it('is kept when it arrives with the app already open', async () => {
    await openApp();
    await askForCode('dan@example.com');

    await act(async () =>
      router.navigate(
        redirectSystemPath({ path: `wishingwell://l/${SEED_CODES.birthdayLink}` }) as Href,
      ),
    );
    expect(screen).toHavePathname('/sign-in');
    await type('Code', '123456');

    expect(await screen.findByText('Coffee grinder')).toBeOnTheScreen();
  });

  it('leaves a half-written name alone when it arrives during onboarding', async () => {
    await openApp();
    await signIn(NEW_ADDRESS);
    await onboarding();
    await type('Name', 'Eve');

    const path = redirectSystemPath({ path: `wishingwell://l/${SEED_CODES.birthdayLink}` });
    await act(async () => router.navigate(path as Href));

    expect(screen).toHavePathname('/onboarding');
    expect(screen.getByLabelText('Name').props.value).toBe('Eve');
    await press('button', 'Continue');
    expect(await screen.findByText('Coffee grinder')).toBeOnTheScreen();
  });

  it('is opened once: not again for the next person', async () => {
    await openApp(listLink);
    await signIn('dan@example.com');
    await screen.findByText('Coffee grinder');
    await press('button', 'Back');
    await press('tab', 'Me');
    await press('button', 'Log out');

    await signIn('bo@example.com');

    expect(await myWishes()).toBeOnTheScreen();
    expect(screen).toHavePathname('/');
    expect(access()).toEqual([stranger.id]);
  });

  it('is dropped when its reader logs out during onboarding', async () => {
    await openApp(listLink);
    await signIn(NEW_ADDRESS);
    await onboarding();
    await press('button', 'Log out');

    await signIn('bo@example.com');

    expect(await myWishes()).toBeOnTheScreen();
    await act(() => jest.advanceTimersByTimeAsync(10));
    expect(screen).toHavePathname('/');
    expect(access()).toEqual([]);
  });
});

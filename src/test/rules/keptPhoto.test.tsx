// A photo Android kept is filed for the person who took it, or for no one.
import { act, waitFor } from '@testing-library/react-native';
import * as ImagePicker from 'expo-image-picker';
import { screen } from 'expo-router/testing-library';
import { Platform } from 'react-native';

import { addUser } from '@/lib/api/mock/db';
import { PEOPLE } from '@/lib/api/mock/seed';
import { mock } from '@/lib/api/mock/server';
import { mockUserId } from '@/lib/api/mock/signIn';
import { i18n } from '@/lib/i18n';
import { keepCameraTarget, readCameraTarget } from '@/lib/cameraTarget';
import { peekRecoveredPhoto } from '@/lib/recoveredPhoto';

import { openApp, press } from '../helpers/setupScreens';
import {
  NEW_ADDRESS,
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
const { owner } = PEOPLE;

beforeAll(() => i18n.changeLanguage('en'));
beforeEach(() => {
  freshSignedOutApp();
  keepCameraTarget(null);
});

describe('a photo Android kept while it had closed the app', () => {
  const photo = { canceled: false as const, assets: [{ uri: 'file:///photo.jpg' }] };

  // Only Android keeps one.
  beforeEach(() => {
    Platform.OS = 'android';
  });
  afterEach(() => {
    Platform.OS = 'ios';
  });

  // The app starts signed in, and the phone is still reading the photo.
  const openWithSlowPhoto = async (userId: string | null = owner.id) => {
    let arrive = () => {};
    picker.getPendingResultAsync.mockReturnValueOnce(
      new Promise((resolve) => {
        arrive = () => resolve(photo as ImagePicker.ImagePickerResult);
      }),
    );
    mock.userId = userId;
    await openApp();
    return () => act(async () => arrive());
  };
  const logOut = async () => {
    await press('tab', 'Me');
    await press('button', 'Log out');
  };
  const expectNotFiled = async (wishesBefore: number) => {
    await act(async () => {});
    expect(screen).toHavePathname('/');
    expect(peekRecoveredPhoto()).toBeNull();
    expect(mock.db.wishes).toHaveLength(wishesBefore);
  };

  const leftOver = { userId: owner.id, wishId: '11111111-1111-4111-8111-111111111111' };

  it('leaves nothing on the phone of what it was picked for when there is none', async () => {
    keepCameraTarget(leftOver);
    mock.userId = owner.id;

    await openApp();
    await act(async () => {});

    expect(readCameraTarget()).toBeNull();
  });

  it('keeps what a picker opened meanwhile is for', async () => {
    let none = () => {};
    picker.getPendingResultAsync.mockReturnValueOnce(
      new Promise((resolve) => (none = () => resolve(null))),
    );
    mock.userId = owner.id;
    await openApp();
    keepCameraTarget(leftOver);

    await act(async () => none());

    expect(readCameraTarget()).toEqual(leftOver);
  });

  it('goes to Add for its owner, however long the phone takes', async () => {
    const before = mock.db.wishes.length;
    const arrive = await openWithSlowPhoto();
    await myWishes();

    await arrive();

    await waitFor(() => expect(mock.db.wishes).toHaveLength(before + 1));
    expect(screen).toHavePathname('/add');
  });

  it.each([
    ['the next person', 'bo@example.com'],
    ['its owner, signed in again', 'anna@example.com'],
  ])('that arrives after a log out is not filed for %s', async (_who, address) => {
    const before = mock.db.wishes.length;
    const arrive = await openWithSlowPhoto();
    await logOut();
    await arrive();
    expect(peekRecoveredPhoto()).toBeNull();

    await signIn(address);
    await myWishes();

    await expectNotFiled(before);
  });

  it.each([
    ['the next person', 'bo@example.com'],
    ['its owner, signed in again', 'anna@example.com'],
  ])('that arrives when %s is already signed in is dropped', async (_who, address) => {
    const before = mock.db.wishes.length;
    const arrive = await openWithSlowPhoto();
    await logOut();
    await signIn(address);
    await myWishes();

    await arrive();

    await expectNotFiled(before);
  });

  it('left unread by someone without a name is not filed for the next person', async () => {
    const before = mock.db.wishes.length;
    const nameless = mockUserId(NEW_ADDRESS);
    addUser(mock.db, nameless, '');
    picker.getPendingResultAsync.mockResolvedValueOnce(photo as ImagePicker.ImagePickerResult);
    mock.userId = nameless;
    await openApp();
    await onboarding();

    await press('button', 'Log out');
    await signIn('bo@example.com');
    await myWishes();

    await expectNotFiled(before);
  });

  it('is not filed for whoever signs in to a signed-out app', async () => {
    picker.getPendingResultAsync.mockResolvedValueOnce(photo as ImagePicker.ImagePickerResult);
    await openApp();

    await signIn('bo@example.com');
    await myWishes();
    await act(async () => {});

    expect(picker.getPendingResultAsync).toHaveBeenCalled();
    expect(screen).toHavePathname('/');
  });
});

describe('what a photo was being picked for', () => {
  beforeEach(() => (mock.userId = owner.id));

  it('is forgotten at the next start on a phone that hands no photo back', async () => {
    keepCameraTarget({ userId: owner.id });

    await openApp();

    expect(readCameraTarget()).toBeNull();
  });

  it('is forgotten on log out', async () => {
    await openApp();
    keepCameraTarget({ userId: owner.id });

    await press('tab', 'Me');
    await press('button', 'Log out');

    expect(readCameraTarget()).toBeNull();
  });
});

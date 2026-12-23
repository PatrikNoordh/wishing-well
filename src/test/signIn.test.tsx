// Signing in, the first sign-in, links opened before it, and signing out.
import { act, waitFor } from '@testing-library/react-native';
import * as ImagePicker from 'expo-image-picker';
import { router, type Href } from 'expo-router';
import { fireEvent, screen } from 'expo-router/testing-library';
import { Platform, StyleSheet, type ScaledSize, type ViewStyle } from 'react-native';

import { redirectSystemPath } from '@/app/+native-intent';
import * as auth from '@/lib/api/auth';
import * as profiles from '@/lib/api/profiles';
import { addUser } from '@/lib/api/mock/db';
import { SEED_CODES, PEOPLE } from '@/lib/api/mock/seed';
import { mock, setMockNetwork, setMockSignInCode } from '@/lib/api/mock/server';
import { mockUserId } from '@/lib/api/mock/signIn';
import { takeAfterSignIn } from '@/lib/afterSignIn';
import { i18n } from '@/lib/i18n';
import { peekRecoveredPhoto } from '@/lib/recoveredPhoto';

import { freshApp, openApp, press } from './setupScreens';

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
// What React Native's Jest setup gives every input.
const nativeMethods = jest.requireActual<{ default: { focus: () => void } }>(
  '@react-native/jest-preset/jest/MockNativeMethods',
).default;
const { owner, contact, stranger } = PEOPLE;
const NEW_ADDRESS = 'eve@example.com';

const type = (label: string, value: string) =>
  fireEvent.changeText(screen.getByLabelText(label), value);

async function askForCode(address: string) {
  await type('Email', address);
  await press('button', 'Send code');
  await screen.findByLabelText('Code');
}

async function signIn(address: string) {
  await askForCode(address);
  await type('Code', '123456');
}

const myWishes = () => screen.findByRole('header', { name: 'All' });
const onboarding = () => screen.findByRole('header', { name: "What's your name?" });

async function finishOnboarding(name = 'Eve') {
  await onboarding();
  await type('Name', name);
  await press('button', 'Continue');
}

beforeAll(() => i18n.changeLanguage('en'));
beforeEach(() => {
  freshApp();
  mock.userId = null;
  takeAfterSignIn();
  jest.clearAllMocks();
});

describe('sign-in', () => {
  it('shows the name and the slogan above the email field', async () => {
    await openApp();

    expect(screen.getByRole('header', { name: 'Wishing Well' })).toBeOnTheScreen();
    expect(screen.getByText('Ooh, I want one of those!')).toBeOnTheScreen();
    expect(screen.getByLabelText('Email')).toBeOnTheScreen();
  });

  it('signs a made-up person in with any six digits, on the last one', async () => {
    await openApp();
    await askForCode(' Anna@Example.com ');
    expect(screen.getByText('Write the six-digit code for Anna@Example.com.')).toBeOnTheScreen();
    await type('Code', '12345');
    expect(screen).toHavePathname('/sign-in');

    await type('Code', '000 000');

    expect(await myWishes()).toBeOnTheScreen();
    expect(mock.userId).toBe(owner.id);
  });

  it('hints at the made-up people in a development build only', async () => {
    await openApp();
    expect(screen.getByText(/^Made-up data/)).toBeOnTheScreen();

    Object.assign(globalThis, { __DEV__: false });
    try {
      // Typing draws the screen again.
      await type('Email', 'a');
      expect(screen.queryByText(/^Made-up data/)).toBeNull();
    } finally {
      Object.assign(globalThis, { __DEV__: true });
    }
  });

  it('takes "Sign in" only when all six digits are there', async () => {
    await openApp();
    await askForCode('anna@example.com');

    await type('Code', '12345');

    expect(screen.getByRole('button', { name: 'Sign in' })).toBeDisabled();
  });

  it('locks the code and the way back while the code is checked', async () => {
    await openApp();
    await askForCode('anna@example.com');
    mock.delayMs = 500;

    await type('Code', '123456');

    expect(await screen.findByRole('button', { name: 'Signing in…' })).toBeDisabled();
    expect(screen.getByLabelText('Code').props.editable).toBe(false);
    expect(screen.getByRole('button', { name: 'Use another email' })).toBeDisabled();
    await act(() => jest.advanceTimersByTimeAsync(500));
  });

  it('takes no code while a new one is on its way, and then has the keyboard again', async () => {
    const verify = jest.spyOn(auth, 'verifySignInCode');
    await openApp();
    await askForCode('anna@example.com');
    setMockSignInCode('expired');
    await type('Code', '123456');
    await screen.findByText(/That code has expired/);
    mock.delayMs = 500;
    const focus = jest.mocked(nativeMethods.focus);
    // Locking the field asks for no focus: only unlocking it does.
    focus.mockClear();
    await press('button', 'Send a new code');
    await screen.findByRole('button', { name: 'Sending…' });

    expect(screen.getByLabelText('Code').props.editable).toBe(false);
    await type('Code', '222222');
    expect(verify).toHaveBeenCalledTimes(1);
    expect(focus).not.toHaveBeenCalled();
    await act(() => jest.advanceTimersByTimeAsync(500));

    expect(screen.getByLabelText('Code').props.editable).toBe(true);
    expect(screen.getByLabelText('Code').props.value).toBe('');
    expect(focus).toHaveBeenCalledTimes(1);
    mock.delayMs = 0;
    await type('Code', '222222');
    expect(await myWishes()).toBeOnTheScreen();
  });

  it('keeps no failure from the code step on the email step', async () => {
    await openApp();
    await askForCode('anna@example.com');
    setMockSignInCode('expired');
    await type('Code', '123456');
    await screen.findByText(/That code has expired/);
    setMockNetwork('offline');
    await press('button', 'Send a new code');
    await screen.findByText(/No network/);

    await press('button', 'Use another email');

    expect(screen.getByLabelText('Email')).toBeOnTheScreen();
    expect(screen.queryByText(/No network/)).toBeNull();
  });

  it('keeps no failure of a check on the email step', async () => {
    await openApp();
    await askForCode('anna@example.com');
    setMockNetwork('offline');
    await type('Code', '123456');
    await screen.findByText(/No network/);

    await press('button', 'Use another email');

    expect(screen.queryByText(/No network/)).toBeNull();
  });

  it.each(['', 'anna', 'anna@', '   ', `${'a'.repeat(2000)}`])(
    'asks for an email address instead of sending to %j',
    async (address) => {
      await openApp();
      await type('Email', address);

      await press('button', 'Send code');

      expect(screen.getByText('Write your email address.')).toBeOnTheScreen();
      expect(screen.queryByLabelText('Code')).toBeNull();
    },
  );

  it('says it is sending, and sends once', async () => {
    mock.delayMs = 500;
    const send = jest.spyOn(auth, 'sendSignInCode');
    await openApp();
    await type('Email', 'anna@example.com');

    await press('button', 'Send code');

    expect(await screen.findByRole('button', { name: 'Sending…' })).toBeDisabled();
    // The keyboard's send key, while the first one is on its way.
    await fireEvent(screen.getByLabelText('Email'), 'submitEditing');
    expect(send).toHaveBeenCalledTimes(1);
    expect(await screen.findByLabelText('Code')).toBeOnTheScreen();
  });

  it('says a wrong code is wrong, and takes the next one', async () => {
    await openApp();
    await askForCode('anna@example.com');
    setMockSignInCode('wrong');

    await type('Code', '111111');
    expect(
      await screen.findByText('That code is not right. Check the email and try again.'),
    ).toBeOnTheScreen();
    expect(mock.userId).toBeNull();

    await type('Code', '11111');
    expect(screen.queryByText(/That code is not right/)).toBeNull();
    await type('Code', '222222');
    expect(await myWishes()).toBeOnTheScreen();
  });

  // What the field holds after "222222" is pasted beside a wrong "111111", by where the
  // caret was.
  it.each([
    ['after', '111111222222'],
    ['before', '222222111111'],
    ['inside', '111222222111'],
    ['after, with a space', '111111222 222'],
  ])('takes a code pasted %s the wrong one', async (_where, held) => {
    const verify = jest.spyOn(auth, 'verifySignInCode');
    await openApp();
    await askForCode('anna@example.com');
    setMockSignInCode('wrong');
    await type('Code', '111111');
    await screen.findByText(/That code is not right/);

    await type('Code', held);

    expect(await myWishes()).toBeOnTheScreen();
    expect(verify).toHaveBeenLastCalledWith('anna@example.com', '222222');
  });

  it('lets one digit of a wrong code be corrected', async () => {
    const verify = jest.spyOn(auth, 'verifySignInCode');
    await openApp();
    await askForCode('anna@example.com');
    setMockSignInCode('wrong');
    await type('Code', '111111');
    await screen.findByText(/That code is not right/);

    // A digit too many changes nothing and sends nothing.
    await type('Code', '1111112');
    expect(screen.getByLabelText('Code').props.value).toBe('111111');
    await type('Code', '11111');
    await type('Code', '111112');

    expect(await myWishes()).toBeOnTheScreen();
    expect(verify).toHaveBeenCalledTimes(2);
    expect(verify).toHaveBeenLastCalledWith('anna@example.com', '111112');
  });

  it('keeps the caret at the end, where no box shows it', async () => {
    await openApp();
    await askForCode('anna@example.com');
    await type('Code', '123');

    expect(screen.getByLabelText('Code').props.selection).toEqual({ start: 3, end: 3 });
  });

  it('offers a new code when the code has expired', async () => {
    await openApp();
    await askForCode('anna@example.com');
    setMockSignInCode('expired');
    await type('Code', '111111');
    expect(await screen.findByText('That code has expired. Send a new one.')).toBeOnTheScreen();

    await press('button', 'Send a new code');

    await waitFor(() => expect(screen.queryByText(/has expired/)).toBeNull());
    expect(screen.getByLabelText('Code').props.value).toBe('');
    await type('Code', '222222');
    expect(await myWishes()).toBeOnTheScreen();
  });

  it('keeps offering a new code until one has been sent', async () => {
    await openApp();
    await askForCode('anna@example.com');
    setMockSignInCode('expired');
    await type('Code', '111111');
    await screen.findByText('That code has expired. Send a new one.');

    // Typing over the old code, and a send that fails, change nothing about that.
    await type('Code', '11111');
    setMockNetwork('offline');
    await press('button', 'Send a new code');

    expect(await screen.findByText(/No network/)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Send a new code' })).toBeOnTheScreen();
  });

  it('says when there is no network, on both steps, and can try again', async () => {
    await openApp();
    await type('Email', 'anna@example.com');
    setMockNetwork('offline');
    await press('button', 'Send code');
    const offline = 'No network. Check the connection and try again.';
    expect(await screen.findByText(offline)).toBeOnTheScreen();

    setMockNetwork('online');
    await press('button', 'Send code');
    await screen.findByLabelText('Code');
    setMockNetwork('offline');
    await type('Code', '123456');
    expect(await screen.findByText(offline)).toBeOnTheScreen();

    setMockNetwork('online');
    await press('button', 'Sign in');
    expect(await myWishes()).toBeOnTheScreen();
  });

  it('goes back to the email field for another address', async () => {
    await openApp();
    await askForCode('anna@example.com');

    await press('button', 'Use another email');

    expect(screen.getByLabelText('Email').props.value).toBe('anna@example.com');
    expect(screen.queryByLabelText('Code')).toBeNull();
  });
});

describe('the first sign-in', () => {
  it('asks for a name, saves it, and goes straight to the camera', async () => {
    await openApp();
    await signIn(NEW_ADDRESS);
    expect(await onboarding()).toBeOnTheScreen();
    expect(screen).toHavePathname('/onboarding');
    expect(
      screen.getByText('Everything you add is yours alone until you choose to share it.'),
    ).toBeOnTheScreen();

    await finishOnboarding('  Eve  ');

    await waitFor(() => expect(picker.launchCameraAsync).toHaveBeenCalledTimes(1));
    expect(screen).toHavePathname('/add');
    const eve = mock.db.profiles.find((p) => p.id === mockUserId(NEW_ADDRESS));
    expect(eve).toMatchObject({ display_name: 'Eve', birthday: null });
  });

  it('keeps no email address anywhere in the store', async () => {
    await openApp();
    await signIn(NEW_ADDRESS);
    await finishOnboarding();

    await waitFor(() => expect(screen).toHavePathname('/add'));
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

    await waitFor(() => expect(screen).toHavePathname('/add'));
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

    await waitFor(() => expect(screen).toHavePathname('/add'));
  });

  it('can be left by logging out, and reaches no other screen before', async () => {
    await openApp();
    await signIn(NEW_ADDRESS);
    await onboarding();

    await act(async () => router.navigate('/people'));
    expect(screen).toHavePathname('/onboarding');

    await press('button', 'Log out');
    expect(await screen.findByRole('button', { name: 'Send code' })).toBeOnTheScreen();
  });
});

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

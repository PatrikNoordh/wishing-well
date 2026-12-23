// The sign-in screen: the email address, then the code.
import { act, waitFor } from '@testing-library/react-native';
import { fireEvent, screen } from 'expo-router/testing-library';

import * as auth from '@/lib/api/auth';
import { PEOPLE } from '@/lib/api/mock/seed';
import { mock, setMockNetwork, setMockSignInCode } from '@/lib/api/mock/server';
import { i18n } from '@/lib/i18n';

import { openApp, press } from '../helpers/setupScreens';
import { askForCode, freshSignedOutApp, myWishes, type } from '../helpers/signInSteps';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({
  getPendingResultAsync: jest.fn(async () => null),
  requestCameraPermissionsAsync: jest.fn(async () => ({ granted: true })),
  launchCameraAsync: jest.fn(async () => ({ canceled: true, assets: null })),
  launchImageLibraryAsync: jest.fn(),
}));

// What React Native's Jest setup gives every input.
const nativeMethods = jest.requireActual<{ default: { focus: () => void } }>(
  '@react-native/jest-preset/jest/MockNativeMethods',
).default;
const { owner } = PEOPLE;

beforeAll(() => i18n.changeLanguage('en'));
beforeEach(freshSignedOutApp);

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

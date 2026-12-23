// The mock sign-in accepts any code, so it must never work in a build for the family's phones.
import { sendSignInCode, verifySignInCode } from '@/lib/api/auth';
import { mock } from '@/lib/api/mock/server';
import { setSessionUserId } from '@/lib/api/session';

import { freshApp, openApp } from '../helpers/setupScreens';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));

describe('the mock sign-in outside a development build', () => {
  beforeEach(() => {
    freshApp();
    mock.userId = null;
    Object.assign(globalThis, { __DEV__: false });
  });
  afterEach(() => {
    Object.assign(globalThis, { __DEV__: true });
    jest.restoreAllMocks();
  });

  it.each([
    ['sends no code', () => sendSignInCode('anna@example.com')],
    ['accepts no code', () => verifySignInCode('anna@example.com', '123456')],
  ])('%s', async (_name, call) => {
    await expect(call()).rejects.toThrow('only mock data');
    expect(mock.userId).toBeNull();
  });

  it('takes over no session', () => {
    expect(() => setSessionUserId('00000000-0000-4000-a000-000000000001')).toThrow(
      'only mock data',
    );
  });

  it('never draws the sign-in screen', async () => {
    // React reports the error it rethrows.
    jest.spyOn(console, 'error').mockImplementation(() => {});

    await expect(openApp()).rejects.toThrow('only mock data');
  });
});

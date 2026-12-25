import { act } from '@testing-library/react-native';
import { router, type Href } from 'expo-router';
import { screen } from 'expo-router/testing-library';

import { PEOPLE, SEED_CODES } from '@/lib/api/mock/seed';
import { mock } from '@/lib/api/mock/server';
import { takeAfterSignIn } from '@/lib/afterSignIn';
import { i18n } from '@/lib/i18n';

import { freshApp, openApp, seededId } from '../helpers/setupScreens';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({ getPendingResultAsync: jest.fn(async () => null) }));

// Every screen there is for someone signed in.
const ROUTES = [
  ['/', () => '/'],
  ['/me', () => '/me'],
  ['/profile', () => '/profile'],
  ['/people', () => '/people'],
  ['/reserved', () => '/reserved'],
  ['/add', () => '/add'],
  ['/welcome', () => '/welcome'],
  ['/developer', () => '/developer'],
  ['a wish', () => `/wish/${seededId('Sofa')}`],
  ['a wish to edit', () => `/edit/${seededId('Sofa')}`],
  ['a person', () => `/person/${PEOPLE.owner.id}`],
  ['an invite', () => `/invite/${SEED_CODES.inviteFromOwner}`],
  ['a list link', () => `/l/${SEED_CODES.birthdayLink}`],
] as const;

describe('a signed-out person', () => {
  beforeAll(() => i18n.changeLanguage('en'));
  beforeEach(() => {
    freshApp();
    mock.userId = null;
    takeAfterSignIn();
    // The router says it will not go there.
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  const signInScreen = () => {
    expect(screen).toHavePathname('/sign-in');
    expect(screen.getByRole('button', { name: 'Send code' })).toBeOnTheScreen();
  };

  it.each(ROUTES)('starts on sign-in when the app is opened at %s', async (_name, url) => {
    await openApp(url());

    signInScreen();
  });

  it.each(ROUTES)('stays on sign-in when the app goes to %s', async (_name, url) => {
    await openApp();

    await act(async () => router.navigate(url() as Href));

    signInScreen();
    expect(mock.db.list_link_access).toEqual([]);
  });
});

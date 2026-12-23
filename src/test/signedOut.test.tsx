import { screen } from 'expo-router/testing-library';

import { mock } from '@/lib/api/mock/server';
import { i18n } from '@/lib/i18n';

import { freshApp, openApp, seededId } from './setupScreens';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({ getPendingResultAsync: jest.fn(async () => null) }));

describe('a signed-out person', () => {
  beforeAll(() => i18n.changeLanguage('en'));
  beforeEach(() => {
    freshApp();
    mock.userId = null;
  });

  it.each(['/', '/me', '/people', '/reserved', '/add', '/developer'])(
    'gets the sign-in screen at %s',
    async (url) => {
      await openApp(url);

      expect(screen).toHavePathname('/sign-in');
      expect(screen.getByRole('button', { name: 'Send code' })).toBeOnTheScreen();
    },
  );

  it("gets the sign-in screen at a wish's address", async () => {
    await openApp(`/wish/${seededId('Sofa')}`);

    expect(screen).toHavePathname('/sign-in');
    expect(screen.queryByText('Sofa')).toBeNull();
  });
});

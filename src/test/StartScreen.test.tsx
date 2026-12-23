import { useFonts } from 'expo-font';
import { useLocales, type getLocales } from 'expo-localization';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import RootLayout from '@/app/_layout';
import StartScreen from '@/app/index';
import { i18n } from '@/lib/i18n';

jest.mock('expo-localization', () => ({ getLocales: jest.fn(() => []), useLocales: jest.fn() }));
jest.mock('expo-font', () => ({ useFonts: jest.fn() }));

type PhoneLocale = ReturnType<typeof getLocales>[number];

function setPhoneLanguage(languageCode: string) {
  const locale: PhoneLocale = {
    languageTag: languageCode,
    languageCode,
    languageScriptCode: null,
    regionCode: null,
    languageRegionCode: null,
    currencyCode: null,
    currencySymbol: null,
    languageCurrencyCode: null,
    languageCurrencySymbol: null,
    decimalSeparator: null,
    digitGroupingSeparator: null,
    textDirection: 'ltr',
    measurementSystem: null,
    temperatureUnit: null,
  };
  jest.mocked(useLocales).mockReturnValue([locale]);
}

describe('StartScreen', () => {
  beforeEach(() => {
    setPhoneLanguage('sv');
    jest.mocked(useFonts).mockReturnValue([true, null]);
  });

  it('opens at start and shows the app name as the heading', async () => {
    await renderRouter({ _layout: RootLayout, index: StartScreen });

    expect(screen).toHavePathname('/');
    expect(screen.getByRole('header', { name: 'Wishing Well' })).toBeOnTheScreen();
  });

  it('opens the developer screen when the name is long-pressed', async () => {
    await renderRouter({ _layout: RootLayout, index: StartScreen, developer: () => null });

    await fireEvent(screen.getByRole('header', { name: 'Wishing Well' }), 'longPress');

    expect(screen).toHavePathname('/developer');
  });

  it('has no way to the developer screen outside a development build', async () => {
    Object.assign(globalThis, { __DEV__: false });
    try {
      await renderRouter({ index: StartScreen, developer: () => null });

      await fireEvent(screen.getByRole('header', { name: 'Wishing Well' }), 'longPress');

      expect(screen).toHavePathname('/');
    } finally {
      Object.assign(globalThis, { __DEV__: true });
    }
  });

  it('does not start with mock data in a release build', async () => {
    Object.assign(globalThis, { __DEV__: false });
    // React reports the error it rethrows.
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await expect(renderRouter({ _layout: RootLayout, index: StartScreen })).rejects.toThrow(
        'only mock data',
      );
    } finally {
      Object.assign(globalThis, { __DEV__: true });
      log.mockRestore();
    }
  });

  it('starts in Swedish when the phone speaks neither language', () => {
    expect(i18n.options.lng).toBe('sv');
  });

  it("follows the phone's language while the app is open", async () => {
    setPhoneLanguage('en');
    await renderRouter({ _layout: RootLayout, index: StartScreen });

    await waitFor(() => expect(i18n.language).toBe('en'));
  });

  it('opens in the system font when the fonts fail to load', async () => {
    jest.mocked(useFonts).mockReturnValue([false, new Error('no fonts')]);
    await renderRouter({ _layout: RootLayout, index: StartScreen });

    expect(screen.getByRole('header', { name: 'Wishing Well' })).toBeOnTheScreen();
  });
});

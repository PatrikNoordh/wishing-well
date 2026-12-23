import { useFonts } from 'expo-font';
import { useLocales, type getLocales } from 'expo-localization';
import { renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { resetMock } from '@/lib/api/mock/server';
import { i18n } from '@/lib/i18n';

import { appRoutes } from './helpers/appRoutes';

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

const start = () => renderRouter(appRoutes);
const heading = () => screen.findByRole('header', { name: /^(All|Allt)$/ });

describe('app start', () => {
  beforeEach(() => {
    resetMock();
    setPhoneLanguage('sv');
    jest.mocked(useFonts).mockReturnValue([true, null]);
  });

  it('opens on my wishes, with the four tabs around the camera', async () => {
    await start();

    expect(screen).toHavePathname('/');
    expect(await heading()).toBeOnTheScreen();
    expect(screen.getAllByRole('tab')).toHaveLength(4);
  });

  it('does not start with mock data in a release build', async () => {
    Object.assign(globalThis, { __DEV__: false });
    // React reports the error it rethrows.
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await expect(start()).rejects.toThrow('only mock data');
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
    await start();

    await waitFor(() => expect(i18n.language).toBe('en'));
  });

  it('opens in the system font when the fonts fail to load', async () => {
    jest.mocked(useFonts).mockReturnValue([false, new Error('no fonts')]);
    await start();

    expect(await heading()).toBeOnTheScreen();
  });
});

// An address that no screen has, such as an invite or a list link without its code.
import { router, type Href } from 'expo-router';
import { act, screen } from 'expo-router/testing-library';

import { PEOPLE } from '@/lib/api/mock/seed';
import { mock } from '@/lib/api/mock/server';
import { i18n } from '@/lib/i18n';
import { saveSetting } from '@/lib/settings';

import { words } from '../helpers/screenQueries';
import { freshApp, openApp, press } from '../helpers/setupScreens';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({ getPendingResultAsync: jest.fn(async () => null) }));

const settle = () => act(() => jest.advanceTimersByTimeAsync(1000));

// The app in Swedish: expo-router's own page is in English only.
beforeEach(async () => {
  freshApp();
  saveSetting('language', 'sv');
  await i18n.changeLanguage('sv');
});

describe('an address no screen has, signed in without a name', () => {
  it('leads back to onboarding', async () => {
    mock.userId = PEOPLE.owner.id;
    mock.db.profiles.find((profile) => profile.id === PEOPLE.owner.id)!.display_name = '';
    await openApp('/hello');
    await settle();

    await press('button', i18n.t('actions.back'));
    await settle();

    expect(screen.queryByText(i18n.t('notFound.text'))).toBeNull();
    expect(screen).toHavePathname('/onboarding');
  });
});

describe('an address no screen has, opened on top of a screen', () => {
  it('leads back to that screen', async () => {
    mock.userId = PEOPLE.owner.id;
    await openApp('/people');
    await settle();
    await act(async () => router.push('/hello' as Href));
    await settle();

    await press('button', i18n.t('actions.back'));
    await settle();

    expect(screen).toHavePathname('/people');
  });
});

describe.each([
  ['signed in', PEOPLE.owner.id],
  ['signed out', null],
])('an address no screen has, %s', (_who, userId) => {
  it.each(['/invite', '/l', '/hello'])('%s is told in the app’s own words', async (url) => {
    mock.userId = userId;
    await openApp(url);
    await settle();

    const text = i18n.t('notFound.text');
    expect(screen.getByText(text)).toBeOnTheScreen();
    expect(words()).not.toContain('Unmatched Route');

    await press('button', i18n.t('actions.back'));
    await settle();

    expect(screen.queryByText(text)).toBeNull();
    expect(screen).toHavePathname(userId ? '/' : '/sign-in');
  });
});

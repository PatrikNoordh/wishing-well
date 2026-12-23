// Who sees my wishes is read in one go, however many lists and wishes have chosen people.
import { waitFor } from 'expo-router/testing-library';

import * as listShares from '@/lib/api/listShares';
import * as wishAudience from '@/lib/api/wishAudience';
import { mock } from '@/lib/api/mock/server';
import { PEOPLE } from '@/lib/api/mock/seed';
import { i18n } from '@/lib/i18n';

import { words } from '../helpers/screenQueries';
import { freshApp, openApp } from '../helpers/setupScreens';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({ getPendingResultAsync: jest.fn(async () => null) }));

beforeAll(() => i18n.changeLanguage('en'));
beforeEach(freshApp);
afterEach(() => jest.restoreAllMocks());

it('asks once for the lists and once for the wishes', async () => {
  mock.db.lists.filter((l) => !l.is_main).forEach((l) => (l.share = 'people'));
  mock.db.wishes
    .filter((w) => w.owner_id === PEOPLE.owner.id)
    .forEach((w) => (w.audience = 'people'));
  const requests = [
    jest.spyOn(listShares, 'fetchMyListShares'),
    jest.spyOn(wishAudience, 'fetchMyWishAudiences'),
  ];
  const perRow = [
    jest.spyOn(listShares, 'fetchListShares'),
    jest.spyOn(wishAudience, 'fetchWishAudience'),
  ];

  await openApp('/');
  // Only the headphones have someone chosen.
  await waitFor(() => expect(words()).toContain('Who can see this: Bo'));

  requests.forEach((spy) => expect(spy).toHaveBeenCalledTimes(1));
  perRow.forEach((spy) => expect(spy).not.toHaveBeenCalled());
});

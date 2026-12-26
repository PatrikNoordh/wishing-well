import { redirectSystemPath } from '@/app/+native-intent';
import { SEED_CODES } from '@/lib/api/mock/seed';
import { mock, resetMock } from '@/lib/api/mock/server';

import { parseLink, takeAfterSignIn } from './afterSignIn';

const code = SEED_CODES.birthdayLink;
const list = { pathname: '/l/[code]', params: { code } };
const invite = { pathname: '/invite/[code]', params: { code } };

describe('a link from outside the app', () => {
  beforeEach(() => {
    resetMock();
    takeAfterSignIn();
  });

  it.each([
    [`wishingwell://l/${code}`, list],
    [`Wishingwell://L/${code}`, list],
    [`wishingwell://INVITE/${code}`, invite],
    [`wishingwell:///invite/${code}`, invite],
    [`wishingwell://invite/${code}/?from=mail#x`, invite],
    [`/l/${code}`, list],
    [`l/${code}`, list],
  ])('is read from %s', (path, link) => {
    expect(parseLink(path)).toEqual(link);
  });

  it.each([
    'wishingwell:///',
    '/',
    `wishingwell://wish/${code}`,
    `wishingwell://l/${code}0`,
    'wishingwell://l/abc',
    `wishingwell://l/${code}/more`,
    `https://example.com/l/${code}`,
    `wishingwell://expo-development-client/?url=/l/${code}`,
  ])('is not read from %s', (path) => {
    expect(parseLink(path)).toBeNull();
  });

  it('waits when no one is signed in', () => {
    mock.userId = null;

    expect(redirectSystemPath({ path: `wishingwell://l/${code}` })).toBe('/sign-in');

    expect(takeAfterSignIn()).toEqual(list);
    expect(takeAfterSignIn()).toBeNull();
  });

  it('is left to the router for someone signed in', () => {
    const path = `wishingwell://l/${code}`;

    expect(redirectSystemPath({ path })).toBe(path);
    expect(takeAfterSignIn()).toBeNull();
  });

  it('leaves other addresses alone when no one is signed in', () => {
    mock.userId = null;

    expect(redirectSystemPath({ path: 'wishingwell:///' })).toBe('wishingwell:///');
    expect(takeAfterSignIn()).toBeNull();
  });
});

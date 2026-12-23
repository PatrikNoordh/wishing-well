import app from '../../app.json';

import { parseLink } from './afterSignIn';
import { listLinkUrl } from './listLink';

const CODE = 'ab'.repeat(16);

it('is a link this app opens', () => {
  expect(listLinkUrl(CODE)).toBe(`${app.expo.scheme}://l/${CODE}`);
  expect(parseLink(listLinkUrl(CODE))).toEqual({ pathname: '/l/[code]', params: { code: CODE } });
});

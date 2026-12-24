import { inviteLinkUrl } from './inviteLink';
import { listLinkUrl } from './listLink';
import { parsePastedLink } from './pastedLink';

const code = 'a1'.repeat(16);
const invite = { pathname: '/invite/[code]', params: { code } };
const list = { pathname: '/l/[code]', params: { code } };

describe('a pasted link', () => {
  it.each([
    [inviteLinkUrl(code), invite],
    [listLinkUrl(code), list],
    [`  ${listLinkUrl(code)}\n`, list],
    [`Here: ${inviteLinkUrl(code)}.`, invite],
    [`(${inviteLinkUrl(code)})`, invite],
    [`”${listLinkUrl(code)}”`, list],
  ])('is read from %j', (text, link) => {
    expect(parsePastedLink(text)).toEqual(link);
  });

  it.each([
    '',
    'wishingwell://',
    code,
    `/invite/${code}`,
    `invite/${code}`,
    `https://invite/${code}`,
    `https://example.com/l/${code}`,
    `other://invite/${code}`,
    `wishingwell://wish/${code}`,
    `wishingwell://invite/${code}0`,
    `wishingwell://l/${code}/more`,
    `${'x '.repeat(600)}${inviteLinkUrl(code)}`,
  ])('is not read from %j', (text) => {
    expect(parsePastedLink(text)).toBeNull();
  });
});

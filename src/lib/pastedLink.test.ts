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
    // What chat apps and keyboards put around a link.
    [`${inviteLinkUrl(code)}\u200B`, invite],
    [`${inviteLinkUrl(code)}\u200D\u2060`, invite],
    [`${listLinkUrl(code)}\u200E`, list],
    [`${listLinkUrl(code)}…`, list],
    [`*${inviteLinkUrl(code)}*`, invite],
    [`**${listLinkUrl(code)}**.`, list],
    [`_${inviteLinkUrl(code)}_`, invite],
    [`~${inviteLinkUrl(code)}~`, invite],
    [`\`${inviteLinkUrl(code)}\``, invite],
    [`Wishingwell://Invite/${code}`, invite],
    [`wishingwell://invite/abc then ${inviteLinkUrl(code)}`, invite],
    [`wishingwell://wish/${code} ${listLinkUrl(code)}`, list],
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
    // Codes are made in lower case and compared as they are.
    `wishingwell://invite/${code.toUpperCase()}`,
    `wishingwell://l/${code.slice(0, -1)}A`,
    `wishingwell://invite/${code}…0`,
    `wishingwell://invite/${code}*more`,
    `wishingwell://invite/${code.slice(1)}\u200B`,
    `${'x '.repeat(600)}${inviteLinkUrl(code)}`,
  ])('is not read from %j', (text) => {
    expect(parsePastedLink(text)).toBeNull();
  });
});

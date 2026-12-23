import { sendSignInCode, verifySignInCode } from './auth';
import { ApiError } from './errors';
import { mock, resetMock, setMockSignInCode } from './mock/server';
import { PEOPLE } from './mock/seed';
import { mockUserId } from './mock/signIn';
import { getSession, setSessionUserId } from './session';

const code = (wanted: ApiError['code']) => expect.objectContaining({ code: wanted });

describe('the mock sign-in', () => {
  beforeEach(() => {
    resetMock();
    mock.delayMs = 0;
    mock.userId = null;
  });

  it.each(['', 'anna', 'a@b', null])('refuses %j as an address', async (address) => {
    await expect(sendSignInCode(address as string)).rejects.toEqual(code('invalid_input'));
  });

  it('checks no code for something that is no address', async () => {
    await expect(verifySignInCode('anna', '123456')).rejects.toEqual(code('invalid_input'));
  });

  it.each(['', '12345', '1234567', '12345a'])('refuses %j as a code', async (typed) => {
    await expect(verifySignInCode('anna@example.com', typed)).rejects.toEqual(
      code('invalid_input'),
    );
  });

  it('knows the made-up people by their addresses, however they are written', async () => {
    await expect(verifySignInCode(' BO@example.com', '000000')).resolves.toBe(PEOPLE.contact.id);
  });

  it('gives any other address a person of its own, the same every time', async () => {
    const first = await verifySignInCode('eve@example.com', '123456');
    const again = await verifySignInCode('eve@example.com', '654321');
    const other = await verifySignInCode('fred@example.com', '123456');

    expect(again).toBe(first);
    expect(other).not.toBe(first);
    expect(Object.values(PEOPLE).map((p) => p.id)).not.toContain(first);
    // A profile and a private main list each, as handle_new_user makes them.
    expect(mock.db.profiles.filter((p) => p.id === first)).toHaveLength(1);
    expect(mock.db.lists.filter((l) => l.owner_id === first)).toEqual([
      expect.objectContaining({ is_main: true, share: 'private' }),
    ]);
  });

  it('does not take over the session by itself', async () => {
    await verifySignInCode('anna@example.com', '123456');
    expect(getSession()).toBeNull();
  });

  it('asks a new person for a name, and no one else', async () => {
    setSessionUserId(mockUserId('eve@example.com'));
    await verifySignInCode('eve@example.com', '123456');
    expect(getSession()).toMatchObject({ needsName: true });

    setSessionUserId(PEOPLE.owner.id);
    expect(getSession()).toMatchObject({ needsName: false });
  });

  it.each([
    ['wrong', 'code_wrong'],
    ['expired', 'code_expired'],
  ] as const)('can answer once that the code is %s', async (outcome, wanted) => {
    setMockSignInCode(outcome);

    await expect(verifySignInCode('anna@example.com', '123456')).rejects.toEqual(code(wanted));
    await expect(verifySignInCode('anna@example.com', '123456')).resolves.toBe(PEOPLE.owner.id);
  });
});

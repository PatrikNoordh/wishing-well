// An invite, opened by someone who can accept it and by those who cannot.
import { act, waitFor } from '@testing-library/react-native';
import { fireEvent, screen } from 'expo-router/testing-library';

import * as acceptApi from '@/lib/api/acceptInvite';
import * as listsApi from '@/lib/api/lists';
import { ApiError } from '@/lib/api/errors';
import { PEOPLE, SEED_CODES } from '@/lib/api/mock/seed';
import { mock } from '@/lib/api/mock/server';
import * as previewApi from '@/lib/api/previewInvite';
import { i18n } from '@/lib/i18n';

import { button, openAs } from '../helpers/screenQueries';
import { freshApp, press } from '../helpers/setupScreens';
import { holdNextRead } from '../helpers/slowReads';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({ getPendingResultAsync: jest.fn(async () => null) }));

const { owner, contact, stranger } = PEOPLE;

beforeAll(() => i18n.changeLanguage('en'));
beforeEach(freshApp);
afterEach(() => jest.restoreAllMocks());

describe('an invite', () => {
  const fromAnna = `/invite/${SEED_CODES.inviteFromOwner}`;
  const dead = 'This invite no longer works. Ask for a new one.';

  it('says who it is from, and "Accept" makes the two contacts', async () => {
    await openAs(stranger, fromAnna);
    expect(await screen.findByText('Anna wants to add you as a contact.')).toBeOnTheScreen();

    await press('button', 'Accept');

    expect(await screen.findByText("You're now contacts.")).toBeOnTheScreen();
    expect(screen.getByText('Anna chooses what you get to see.')).toBeOnTheScreen();
    await press('button', 'Done');
    expect(await screen.findByRole('button', { name: /^Anna/ })).toBeOnTheScreen();
  });

  it('"Not now" leaves without accepting', async () => {
    await openAs(stranger, fromAnna);
    await screen.findByText('Anna wants to add you as a contact.');

    await press('button', 'Not now');

    expect(await screen.findByRole('header', { name: 'All' })).toBeOnTheScreen();
    expect(mock.db.invites.every((invite) => invite.accepted_at === null)).toBe(true);
  });

  it('tells someone already a contact why not', async () => {
    await openAs(contact, fromAnna);
    await screen.findByText('Anna wants to add you as a contact.');

    await press('button', 'Accept');

    expect(await screen.findByText('You are already contacts.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Accept' })).toBeNull();
  });

  it('says it is their own invite before there is anything to accept', async () => {
    await openAs(owner, fromAnna);

    expect(await screen.findByText('This is your own invite.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Accept' })).toBeNull();
    expect(screen.queryByText('Anna wants to add you as a contact.')).toBeNull();
  });

  it.each([
    ['invite_not_found', 'This invite does not exist. Ask for a new one.'],
    ['invite_used', 'This invite has already been used.'],
    ['invite_expired', 'This invite has expired. Ask for a new one.'],
    ['invite_own', 'This is your own invite.'],
    ['already_connected', 'You are already contacts.'],
    ['not_signed_in', 'You need to sign in first.'],
  ] as const)('says what %s means', async (code, message) => {
    jest.spyOn(acceptApi, 'acceptInvite').mockRejectedValue(new ApiError(code));
    await openAs(stranger, fromAnna);
    await screen.findByText('Anna wants to add you as a contact.');

    await press('button', 'Accept');

    expect(await screen.findByText(message)).toBeOnTheScreen();
  });

  it('sends "Accept" once when it is pressed twice at once', async () => {
    const accept = jest.spyOn(acceptApi, 'acceptInvite');
    await openAs(stranger, fromAnna);
    await screen.findByText('Anna wants to add you as a contact.');
    const button_ = button('Accept');

    await act(async () => {
      void fireEvent.press(button_);
      void fireEvent.press(button_);
    });

    expect(await screen.findByText("You're now contacts.")).toBeOnTheScreen();
    expect(accept).toHaveBeenCalledTimes(1);
  });

  it('does not call the invite dead when the answer to "Accept" is lost', async () => {
    const real = acceptApi.acceptInvite;
    jest.spyOn(acceptApi, 'acceptInvite').mockImplementation(async (code) => {
      await real(code);
      throw new ApiError('network');
    });
    await openAs(stranger, fromAnna);
    await screen.findByText('Anna wants to add you as a contact.');

    await press('button', 'Accept');

    expect(
      await screen.findByText(
        'This invite can no longer be used. If “Accept” went through, Anna is under People. Otherwise ask for a new one.',
      ),
    ).toBeOnTheScreen();
    await press('button', 'Done');
    expect(await screen.findByRole('button', { name: /^Anna/ })).toBeOnTheScreen();
  });

  it('nor when the next "Accept" finds it used', async () => {
    const real = acceptApi.acceptInvite;
    const spy = jest.spyOn(acceptApi, 'acceptInvite').mockImplementationOnce(async (code) => {
      await real(code);
      mock.network = 'offline';
      throw new ApiError('network');
    });
    await openAs(stranger, fromAnna);
    await screen.findByText('Anna wants to add you as a contact.');
    await press('button', 'Accept');
    await screen.findByText('No network. Check the connection and try again.');
    spy.mockImplementation(real);
    mock.network = 'online';

    await press('button', 'Accept');

    expect(await screen.findByText(/If “Accept” went through, Anna is/)).toBeOnTheScreen();
  });

  describe('after "Accept"', () => {
    const accept = async (person: { id: string }, url = fromAnna) => {
      await openAs(person, url);
      await screen.findByText(/wants to add you/);
      await press('button', 'Accept');
      await screen.findByText("You're now contacts.");
    };
    const fromDan = `/invite/${SEED_CODES.inviteFromStranger}`;
    const nothing = (name: string) => `Nothing of yours is shared with ${name} yet.`;
    const already = (name: string) => `${name} can already see something you have shared.`;
    const main = (ownerId: string) =>
      mock.db.lists.find((l) => l.owner_id === ownerId && l.is_main)!;

    it('says plainly that nothing is shared yet, and offers to share a list', async () => {
      await accept(stranger);

      expect(await screen.findByText(nothing('Anna'))).toBeOnTheScreen();
      await press('button', 'Share “All”');
      expect(await screen.findByRole('header', { name: 'Share “All”' })).toBeOnTheScreen();
    });

    it('offers each category, and shares only what "Done" says', async () => {
      mock.db.lists.filter((l) => l.owner_id === owner.id).forEach((l) => (l.share = 'private'));
      await accept(owner, fromDan);
      expect(await screen.findByText(nothing('Dan'))).toBeOnTheScreen();
      expect(button('Share “Christmas”')).toBeOnTheScreen();

      await press('button', 'Share “Christmas”');
      const everyone = await screen.findByRole('radio', { name: /^All my contacts/ });
      await waitFor(() => expect(everyone).toBeEnabled());
      await fireEvent.press(everyone);
      // The sheet's "Done", which lies over the screen's.
      await fireEvent.press(screen.getAllByRole('button', { name: 'Done' })[1]);

      expect(await screen.findByText(already('Dan'))).toBeOnTheScreen();
      expect(screen.queryByText(nothing('Dan'))).toBeNull();
    });

    it('does not say "nothing" when a list is shared with all contacts', async () => {
      main(stranger.id).share = 'contacts';

      await accept(stranger);

      expect(await screen.findByText(already('Anna'))).toBeOnTheScreen();
      expect(screen.queryByText(nothing('Anna'))).toBeNull();
    });

    it('nor when the new contact had already opened a link of mine', async () => {
      main(stranger.id).share = 'link';
      mock.db.list_link_access.push({
        list_id: main(stranger.id).id,
        user_id: owner.id,
        created_at: new Date().toISOString(),
      });

      await accept(stranger);

      expect(await screen.findByText(already('Anna'))).toBeOnTheScreen();
    });

    it('claims neither while what is shared cannot be read', async () => {
      await openAs(stranger, fromAnna);
      await screen.findByText(/wants to add you/);
      jest.spyOn(listsApi, 'fetchLists').mockRejectedValue(new ApiError('network'));

      await press('button', 'Accept');

      expect(
        await screen.findByText('No network. Check the connection and try again.'),
      ).toBeOnTheScreen();
      expect(screen.queryByText(nothing('Anna'))).toBeNull();
      expect(screen.queryByText(already('Anna'))).toBeNull();
      expect(button('Try again')).toBeOnTheScreen();
      expect(button('Done')).toBeOnTheScreen();
    });
  });

  it('says when it was used while the screen was open', async () => {
    await openAs(stranger, fromAnna);
    await screen.findByText('Anna wants to add you as a contact.');
    mock.db.invites[0].accepted_at = '2026-12-01T12:00:00.000Z';

    await press('button', 'Accept');

    expect(await screen.findByText('This invite has already been used.')).toBeOnTheScreen();
  });

  it.each([
    ['a code nobody has', `/invite/${'0'.repeat(32)}`],
    ['no code at all', '/invite/nonsense'],
  ])('says it no longer works for %s', async (_name, url) => {
    await openAs(stranger, url);

    expect(await screen.findByText(dead)).toBeOnTheScreen();
  });

  it('keeps the question when "Accept" gets no network', async () => {
    await openAs(stranger, fromAnna);
    await screen.findByText('Anna wants to add you as a contact.');
    mock.network = 'offline';

    await press('button', 'Accept');

    expect(
      await screen.findByText('No network. Check the connection and try again.'),
    ).toBeOnTheScreen();
    expect(button('Accept')).toBeEnabled();
  });

  it('shows loading, then an error with "Try again"', async () => {
    const read = holdNextRead(previewApi, 'previewInvite');
    await openAs(stranger, fromAnna);
    expect(screen.getByRole('progressbar')).toBeOnTheScreen();

    mock.network = 'failing';
    await act(() => read.arrive());
    expect(await screen.findByText('Something went wrong. Try again.')).toBeOnTheScreen();

    mock.network = 'online';
    await press('button', 'Try again');
    expect(await screen.findByText('Anna wants to add you as a contact.')).toBeOnTheScreen();
  });
});

// Half of what the bug hunt found: a refusal that lands after the screen is left.
describe('an "Accept" that fails after the screen is left', () => {
  const fromAnna = `/invite/${SEED_CODES.inviteFromOwner}`;
  const settle = () => act(() => jest.advanceTimersByTimeAsync(1500));

  const acceptAndLeave = async (before: () => void) => {
    await openAs(stranger, fromAnna);
    await screen.findByText('Anna wants to add you as a contact.');
    before();
    mock.delayMs = 600;
    await press('button', 'Accept');
    await press('button', 'Back');
    await settle();
  };

  it('is told that it was refused', async () => {
    await acceptAndLeave(() => {
      const invite = mock.db.invites.find((i) => i.code === SEED_CODES.inviteFromOwner)!;
      invite.accepted_at = new Date().toISOString();
      invite.accepted_by = contact.id;
    });

    expect(
      screen.getByText('Anna’s invite was not accepted. This invite has already been used.'),
    ).toBeOnTheScreen();
    expect(mock.db.connections).toHaveLength(2);
  });

  it('is told that it may not have gone through', async () => {
    await acceptAndLeave(() => (mock.network = 'offline'));

    expect(
      screen.getByText(
        'Anna’s invite could not be confirmed. Check People. No network. Check the connection and try again.',
      ),
    ).toBeOnTheScreen();
  });
});

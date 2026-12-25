// An invite, opened by someone who can accept it and by those who cannot.
import { act, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { fireEvent, screen } from 'expo-router/testing-library';

import * as acceptApi from '@/lib/api/acceptInvite';
import * as connectionsApi from '@/lib/api/connections';
import * as invitesApi from '@/lib/api/invites';
import * as linkAccessApi from '@/lib/api/listLinkAccess';
import * as listsApi from '@/lib/api/lists';
import { ApiError } from '@/lib/api/errors';
import { PEOPLE, SEED_CODES } from '@/lib/api/mock/seed';
import { mock } from '@/lib/api/mock/server';
import * as previewApi from '@/lib/api/previewInvite';
import { i18n } from '@/lib/i18n';

import { comeBack } from '../helpers/appState';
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

// The first "Accept" made the contact, but its answer was lost.
describe('a second "Accept" after a lost answer', () => {
  const fromAnna = `/invite/${SEED_CODES.inviteFromOwner}`;
  const question = 'Anna wants to add you as a contact.';
  const settle = () => act(() => jest.advanceTimersByTimeAsync(1500));

  const loseTheAnswer = () => {
    const real = acceptApi.acceptInvite;
    const spy = jest.spyOn(acceptApi, 'acceptInvite').mockImplementationOnce(async (code) => {
      await real(code);
      throw new ApiError('network');
    });
    return { spy, real };
  };

  // The read after the failure is held, so the question is still up for a second "Accept".
  const acceptUnanswered = async () => {
    const read = holdNextRead(previewApi, 'previewInvite');
    const accept = loseTheAnswer();
    await openAs(stranger, fromAnna);
    await act(() => read.arrive());
    await screen.findByText(question);
    read.holdAgain();
    await press('button', 'Accept');
    await screen.findByText('No network. Check the connection and try again.');
    return { read, ...accept };
  };

  it('is not said to have failed when it lands after the screen is left', async () => {
    await acceptUnanswered();
    mock.delayMs = 600;

    await press('button', 'Accept');
    await press('button', 'Back');
    await settle();

    expect(
      screen.getByText('Anna’s invite could not be confirmed. Check People.'),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/was not accepted/)).toBeNull();
  });

  it('does not call the invite dead while it is on its way', async () => {
    const { read, spy } = await acceptUnanswered();
    spy.mockImplementation(() => new Promise<never>(() => {}));

    await press('button', 'Accept');
    await act(() => read.arrive());
    await settle();

    expect(screen.queryByText('This invite no longer works. Ask for a new one.')).toBeNull();
    expect(screen.getByRole('progressbar')).toBeOnTheScreen();
  });

  it('does not say the invite never existed when it is gone by then', async () => {
    const { spy, real } = await acceptUnanswered();
    spy.mockImplementation(real);
    mock.db.invites.splice(0, 1);

    await press('button', 'Accept');

    expect(await screen.findByText(/If “Accept” went through, Anna is/)).toBeOnTheScreen();
    expect(screen.queryByText('This invite does not exist. Ask for a new one.')).toBeNull();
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

describe('"Accept" on its way', () => {
  const fromAnna = `/invite/${SEED_CODES.inviteFromOwner}`;
  const made = 'You and Anna are now contacts. What you share with all your contacts reaches Anna.';
  const settle = () => act(() => jest.advanceTimersByTimeAsync(1500));
  const accept = async () => {
    await openAs(stranger, fromAnna);
    await screen.findByText('Anna wants to add you as a contact.');
    mock.delayMs = 600;
    await press('button', 'Accept');
  };

  it('cannot be followed by "Not now", which would look like a decline', async () => {
    await accept();

    expect(button('Not now')).toBeDisabled();
  });

  it('is told that it made the contact after the screen is left', async () => {
    await accept();

    await press('button', 'Back');
    await settle();

    expect(mock.db.connections).toHaveLength(3);
    expect(screen.getByText(made)).toBeOnTheScreen();
  });

  it('says it in its place, and in no toast, while the screen is there', async () => {
    await accept();

    await settle();

    expect(screen.getByText("You're now contacts.")).toBeOnTheScreen();
    expect(screen.queryByText(made)).toBeNull();
  });
});

describe('my own invite, while my invites are not read', () => {
  const code = SEED_CODES.inviteFromOwner;
  const question = 'Anna wants to add you as a contact.';
  const own = 'This is your own invite.';
  const settle = () => act(() => jest.advanceTimersByTimeAsync(50));

  it('offers no "Accept" until they are', async () => {
    const read = holdNextRead(invitesApi, 'fetchInvites');
    await openAs(owner, `/invite/${code}`);
    await settle();

    expect(screen.queryByText(question)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Accept' })).toBeNull();
    expect(screen.getByRole('progressbar')).toBeOnTheScreen();

    await act(() => read.arrive());
    expect(await screen.findByText(own)).toBeOnTheScreen();
  });

  it('offers none after a failed read, and "Try again"', async () => {
    const real = invitesApi.fetchInvites;
    let answer: typeof real = () => Promise.reject(new ApiError('network'));
    jest.spyOn(invitesApi, 'fetchInvites').mockImplementation(() => answer());
    await openAs(owner, `/invite/${code}`);

    expect(
      await screen.findByText('No network. Check the connection and try again.'),
    ).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Accept' })).toBeNull();

    answer = real;
    await press('button', 'Try again');
    expect(await screen.findByText(own)).toBeOnTheScreen();
  });

  const offersNothing = () => {
    expect(screen.queryByText(question)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Accept' })).toBeNull();
  };

  it('waits for its own read, and says nothing of one that failed before', async () => {
    const real = invitesApi.fetchInvites;
    let answer = real;
    jest.spyOn(invitesApi, 'fetchInvites').mockImplementation(() => answer());
    await openAs(owner, '/people');
    await screen.findByText('Invite link');
    answer = () => Promise.reject(new ApiError('network'));
    await comeBack();
    answer = () => new Promise<never>(() => {});

    await act(async () => router.navigate(`/invite/${SEED_CODES.inviteFromStranger}`));
    await settle();

    expect(screen.getByRole('progressbar')).toBeOnTheScreen();
    expect(screen.queryByText('No network. Check the connection and try again.')).toBeNull();
    expect(screen.queryByText('Dan wants to add you as a contact.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Accept' })).toBeNull();
  });

  // A read that failed has said nothing about whose the invite is, so neither does the next
  // one before it answers.
  const WAYS = [
    ['coming back', () => comeBack()],
    ['"Try again"', () => press('button', 'Try again')],
  ] as const;
  const noNetwork = 'No network. Check the connection and try again.';
  const failTheFirstRead = async (as: typeof owner) => {
    const read = holdNextRead(invitesApi, 'fetchInvites');
    await openAs(as, `/invite/${code}`);
    await settle();
    mock.network = 'offline';
    await act(async () => read.arrive());
    await settle();
    expect(screen.getByText(noNetwork)).toBeOnTheScreen();
    mock.network = 'online';
    read.holdAgain();
    return read;
  };

  describe.each(WAYS)('after a failed first read, by %s', (_name, again) => {
    it('offers nothing while the next one is on its way, nor when it fails too', async () => {
      const read = await failTheFirstRead(owner);

      await again();
      await settle();
      offersNothing();

      mock.network = 'offline';
      await act(async () => read.arrive());
      await settle();
      offersNothing();
      expect(screen.getByText(noNetwork)).toBeOnTheScreen();
    });

    it('offers the invite of someone else once the next one has answered', async () => {
      const read = await failTheFirstRead(stranger);

      await again();
      await settle();
      offersNothing();
      await act(async () => read.arrive());
      await settle();

      expect(screen.getByText(question)).toBeOnTheScreen();
    });
  });

  it('offers nothing when the invite itself is read after a failed read of mine', async () => {
    const preview = holdNextRead(previewApi, 'previewInvite');
    const read = holdNextRead(invitesApi, 'fetchInvites');
    await openAs(owner, `/invite/${code}`);
    await settle();
    mock.network = 'offline';
    await act(async () => read.arrive());
    await settle();
    mock.network = 'online';
    read.holdAgain();
    await comeBack();

    await act(async () => preview.arrive());
    await settle();

    offersNothing();
  });

  // Shown once it was known not to be my own: a later read that fails takes nothing away.
  it('keeps the question on coming back without network', async () => {
    await openAs(stranger, `/invite/${code}`);
    await screen.findByText(question);

    await comeBack(() => (mock.network = 'offline'));

    expect(screen.getByText(question)).toBeOnTheScreen();
    expect(button('Accept')).toBeEnabled();
    expect(screen.getByText('No network. Showing what was loaded before.')).toBeOnTheScreen();
  });

  it('does not carry over to another invite in the same screen', async () => {
    const real = invitesApi.fetchInvites;
    let answer = real;
    jest.spyOn(invitesApi, 'fetchInvites').mockImplementation(() => answer());
    await openAs(owner, `/invite/${SEED_CODES.inviteFromStranger}`);
    await screen.findByText('Dan wants to add you as a contact.');
    const made = 'b2'.repeat(16);
    mock.db.invites.push({ ...mock.db.invites[0], id: 'later', code: made });
    answer = () => Promise.reject(new ApiError('network'));
    await comeBack();

    await act(async () => router.setParams({ code: made }));
    await settle();

    expect(screen.queryByText(question)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Accept' })).toBeNull();
  });

  // Made on another phone, after People was read here.
  it.each([
    ['is read again', 'held'],
    ['cannot be read again', 'failed'],
  ])('offers none from an older list that %s', async (_name, how) => {
    const real = invitesApi.fetchInvites;
    let answer = real;
    jest.spyOn(invitesApi, 'fetchInvites').mockImplementation(() => answer());
    await openAs(owner, '/people');
    await screen.findByText('Invite link');
    const made = 'b2'.repeat(16);
    mock.db.invites.push({ ...mock.db.invites[0], id: 'later', code: made });
    answer =
      how === 'held'
        ? () => new Promise<never>(() => {})
        : () => Promise.reject(new ApiError('network'));

    await act(async () => router.navigate(`/invite/${made}`));
    await settle();

    expect(screen.queryByText(question)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Accept' })).toBeNull();
  });
});

describe('what is said after "Accept", about who sees what', () => {
  const fromAnna = `/invite/${SEED_CODES.inviteFromOwner}`;
  const nothing = 'Nothing of yours is shared with Anna yet.';
  const already = 'Anna can already see something you have shared.';
  const checking = 'Checking what Anna can see…';
  const never = () => new Promise<never>(() => {});

  const accept = async () => {
    await openAs(stranger, fromAnna);
    await screen.findByText('Anna wants to add you as a contact.');
    await press('button', 'Accept');
    await screen.findByText("You're now contacts.");
  };

  it('claims nothing until who opened my links has been read', async () => {
    jest.spyOn(linkAccessApi, 'fetchMyListLinkAccess').mockImplementation(never);

    await accept();

    expect(await screen.findByText(checking)).toBeOnTheScreen();
    expect(screen.queryByText(nothing)).toBeNull();
    expect(screen.queryByText(already)).toBeNull();
  });

  it('says so when that read fails, and reads it again', async () => {
    const real = linkAccessApi.fetchMyListLinkAccess;
    let answer: typeof real = () => Promise.reject(new ApiError('network'));
    jest.spyOn(linkAccessApi, 'fetchMyListLinkAccess').mockImplementation(() => answer());

    await accept();

    expect(
      await screen.findByText('No network. Check the connection and try again.'),
    ).toBeOnTheScreen();
    expect(screen.queryByText(checking)).toBeNull();
    expect(screen.queryByText(nothing)).toBeNull();

    answer = real;
    await press('button', 'Try again');
    expect(await screen.findByText(nothing)).toBeOnTheScreen();
  });

  it('claims nothing from an old read of it while it is read again', async () => {
    const real = linkAccessApi.fetchMyListLinkAccess;
    let answer = real;
    jest.spyOn(linkAccessApi, 'fetchMyListLinkAccess').mockImplementation(() => answer());
    mock.db.lists.push({
      ...mock.db.lists.find((l) => l.owner_id === stranger.id)!,
      id: 'gifts',
      is_main: false,
      title: 'Gifts',
    });
    await accept();
    await screen.findByText(nothing);
    answer = never;

    await press('button', 'Share “Gifts”');
    const everyone = await screen.findByRole('radio', { name: /^All my contacts/ });
    await waitFor(() => expect(everyone).toBeEnabled());
    await fireEvent.press(everyone);
    await fireEvent.press(screen.getAllByRole('button', { name: 'Done' })[1]);

    expect(await screen.findByText(checking)).toBeOnTheScreen();
    expect(screen.queryByText(already)).toBeNull();
    expect(screen.queryByText(nothing)).toBeNull();
  });

  // People was open before, so there is an older read of my contacts, without the new one.
  it.each([
    ['is being read again', never],
    ['could not be read again', () => Promise.reject(new ApiError('network'))],
  ])('does not say the contact has ended while their list %s', async (_name, later) => {
    const real = connectionsApi.fetchContacts;
    let answer: typeof real = real;
    jest.spyOn(connectionsApi, 'fetchContacts').mockImplementation(() => answer());
    await openAs(stranger, '/people');
    await screen.findByText('No contacts yet.');
    answer = later;

    await act(async () => router.navigate(`/invite/${SEED_CODES.inviteFromOwner}`));
    await screen.findByText('Anna wants to add you as a contact.');
    await press('button', 'Accept');

    expect(await screen.findByText("You're now contacts.")).toBeOnTheScreen();
    expect(screen.queryByText('You and Anna are not contacts any more.')).toBeNull();
  });

  it('does not go on checking for a contact who has removed me already', async () => {
    const real = acceptApi.acceptInvite;
    jest.spyOn(acceptApi, 'acceptInvite').mockImplementation(async (code) => {
      const id = await real(code);
      mock.db.connections.splice(
        mock.db.connections.findIndex((c) => c.id === id),
        1,
      );
      return id;
    });

    await openAs(stranger, fromAnna);
    await screen.findByText('Anna wants to add you as a contact.');
    await press('button', 'Accept');

    expect(await screen.findByText('You and Anna are not contacts any more.')).toBeOnTheScreen();
    expect(screen.queryByText("You're now contacts.")).toBeNull();
    expect(screen.queryByText(checking)).toBeNull();
    await press('button', 'Done');
    expect(await screen.findByRole('header', { name: 'People' })).toBeOnTheScreen();
  });
});

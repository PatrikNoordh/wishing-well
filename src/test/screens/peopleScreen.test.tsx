// "People": my contacts and my open invites.
import { act, waitFor } from '@testing-library/react-native';
import { fireEvent, screen } from 'expo-router/testing-library';
import { Share } from 'react-native';

import * as connections from '@/lib/api/connections';
import { ApiError } from '@/lib/api/errors';
import * as invitesApi from '@/lib/api/invites';
import * as linkAccess from '@/lib/api/listLinkAccess';
import { PEOPLE, SEED_CODES } from '@/lib/api/mock/seed';
import { mock } from '@/lib/api/mock/server';
import { setSessionUserId } from '@/lib/api/session';
import { i18n } from '@/lib/i18n';

import { comeBack } from '../helpers/appState';
import { askToBlock, confirmBlock } from '../helpers/block';
import { button, openAs, words } from '../helpers/screenQueries';
import { freshApp, press } from '../helpers/setupScreens';
import { holdNextRead } from '../helpers/slowReads';
import { settle } from '../helpers/twoPhones';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({ getPendingResultAsync: jest.fn(async () => null) }));

const { owner, contact, stranger } = PEOPLE;

beforeAll(() => i18n.changeLanguage('en'));
beforeEach(() => {
  freshApp();
  jest
    .spyOn(Share, 'share')
    .mockResolvedValue({ action: Share.sharedAction, activityType: undefined });
});
afterEach(() => jest.restoreAllMocks());

describe('People', () => {
  it('lists my contacts and my open invites', async () => {
    await openAs(owner, '/people');

    expect(await screen.findByRole('button', { name: /^Bo, Birthday/ })).toBeOnTheScreen();
    expect(button('Cleo')).toBeOnTheScreen();
    expect(screen.getByText('Invite link')).toBeOnTheScreen();
    expect(screen.getByText(/^Valid until /)).toBeOnTheScreen();
    expect(words()).not.toContain('Dan');

    await press('button', 'Cleo');
    expect(await screen.findByRole('header', { name: 'Cleo' })).toBeOnTheScreen();
  });

  it('leaves out an invite that has expired', async () => {
    mock.db.invites.forEach((invite) => (invite.expires_at = '2020-01-01T00:00:00.000Z'));
    await openAs(owner, '/people');

    expect(await screen.findByRole('button', { name: 'Cleo' })).toBeOnTheScreen();
    expect(screen.queryByText('Invite link')).toBeNull();
  });

  it('says when a birthday is today', async () => {
    const today = new Date();
    const pad = (part: number) => String(part).padStart(2, '0');
    mock.db.profiles.find((p) => p.id === contact.id)!.birthday =
      `1992-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
    await openAs(owner, '/people');

    expect(await screen.findByRole('button', { name: 'Bo, Birthday today' })).toBeOnTheScreen();
  });

  it('says so when there is no one, and what to press', async () => {
    await openAs(stranger, '/people');

    expect(await screen.findByText('No contacts yet.')).toBeOnTheScreen();
    expect(
      screen.getByText('Press “Invite” and send the link to someone you know.'),
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Invite' })).toBeEnabled();
  });

  it('shows loading, then an error with "Try again"', async () => {
    const read = holdNextRead(connections, 'fetchContacts');
    await openAs(owner, '/people');
    expect(screen.getByRole('progressbar')).toBeOnTheScreen();

    mock.network = 'offline';
    await act(() => read.arrive());
    expect(
      await screen.findByText('No network. Check the connection and try again.'),
    ).toBeOnTheScreen();

    mock.network = 'online';
    await press('button', 'Try again');
    expect(await screen.findByRole('button', { name: 'Cleo' })).toBeOnTheScreen();
  });
});

describe('"Invite"', () => {
  const mine = () => mock.db.invites.filter((invite) => invite.inviter_id === owner.id);
  const invitePeople = async () => {
    await openAs(owner, '/people');
    await screen.findByRole('button', { name: 'Cleo' });
  };

  it('makes an invite and opens the share sheet with its link and a few words', async () => {
    await invitePeople();

    await press('button', 'Invite');

    expect(mine()).toHaveLength(2);
    expect(Share.share).toHaveBeenCalledTimes(1);
    expect(Share.share).toHaveBeenCalledWith({
      message:
        'Add me on Wishing Well, so we can share wishes. Open this link, or paste it under People in the app:\n' +
        `wishingwell://invite/${mine()[1].code}`,
    });
    await waitFor(() => expect(screen.getAllByText('Invite link')).toHaveLength(2));
  });

  it('makes one invite for two presses at once', async () => {
    await invitePeople();
    mock.delayMs = 50;
    const invite = button('Invite');

    await act(async () => {
      void fireEvent.press(invite);
      void fireEvent.press(invite);
    });
    await act(() => jest.advanceTimersByTimeAsync(300));

    expect(mine()).toHaveLength(2);
    expect(Share.share).toHaveBeenCalledTimes(1);
  });

  it('says so without network, and shares nothing', async () => {
    await invitePeople();
    mock.network = 'offline';

    await press('button', 'Invite');

    expect(
      await screen.findByText(
        'No invite was shared. No network. Check the connection and try again.',
      ),
    ).toBeOnTheScreen();
    expect(Share.share).not.toHaveBeenCalled();
    expect(button('Invite')).toBeEnabled();
  });

  it('opens no share sheet over another screen, and says so there', async () => {
    await invitePeople();
    mock.delayMs = 100;

    await press('button', 'Invite');
    await press('button', 'Cleo');
    await act(() => jest.advanceTimersByTimeAsync(300));

    expect(Share.share).not.toHaveBeenCalled();
    expect(screen.getByText('No invite was shared. Press “Invite” again.')).toBeOnTheScreen();
  });
});

describe('"Revoke"', () => {
  const revoke = /^Revoke the invite valid until /;

  it('removes the invite, and its link stops working', async () => {
    await openAs(owner, '/people');
    await screen.findByText('Invite link');

    await press('button', revoke);

    await waitFor(() => expect(screen.queryByText('Invite link')).toBeNull());
    expect(mock.db.invites.map((invite) => invite.code)).toEqual([SEED_CODES.inviteFromStranger]);
  });

  it('keeps the invite and says so without network', async () => {
    await openAs(owner, '/people');
    await screen.findByText('Invite link');
    mock.network = 'offline';

    await press('button', revoke);

    expect(
      await screen.findByText(
        'It could not be confirmed that the invite was revoked. No network. Check the connection and try again.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText('Invite link')).toBeOnTheScreen();
  });

  it('shows the new contact when the invite had already been accepted', async () => {
    await openAs(owner, '/people');
    await screen.findByText('Invite link');
    const invite = mock.db.invites.find((i) => i.inviter_id === owner.id)!;
    invite.accepted_at = new Date().toISOString();
    invite.accepted_by = stranger.id;
    mock.db.connections.push({
      id: 'late',
      user_a: owner.id,
      user_b: stranger.id,
      created_at: invite.accepted_at,
    });

    await press('button', revoke);

    expect(await screen.findByRole('button', { name: /^Dan/ })).toBeOnTheScreen();
  });
});

describe('a pasted link', () => {
  const field = 'A link someone sent you';
  const paste = async (text: string) => {
    await openAs(stranger, '/people');
    await screen.findByText('No contacts yet.');
    await fireEvent.changeText(screen.getByLabelText(field), text);
    await press('button', 'Open link');
  };

  it.each([
    ['an invite link', `wishingwell://invite/${SEED_CODES.inviteFromOwner}`],
    [
      'a whole message around it',
      `Add me on Wishing Well:\n  wishingwell://invite/${SEED_CODES.inviteFromOwner}. `,
    ],
  ])('opens the invite from %s', async (_name, text) => {
    await paste(text);

    expect(await screen.findByText('Anna wants to add you as a contact.')).toBeOnTheScreen();
  });

  it('opens a list link', async () => {
    await paste(`wishingwell://l/${SEED_CODES.birthdayLink}`);

    expect(await screen.findByText('Coffee grinder')).toBeOnTheScreen();
  });

  it.each([
    ['nothing', ''],
    ['words', 'see you on Saturday'],
    ['a web address', `https://example.com/invite/${SEED_CODES.inviteFromOwner}`],
    ['another screen of the app', 'wishingwell://me'],
    ['a code cut short', 'wishingwell://invite/a1a1'],
  ])('opens nothing for %s, and says what to paste', async (_name, text) => {
    await paste(text);

    expect(screen.getByText('Paste an invite or list link from Wishing Well.')).toBeOnTheScreen();
    expect(screen).toHavePathname('/people');
  });

  it('forgets the complaint when the text changes', async () => {
    await paste('nonsense');

    await fireEvent.changeText(screen.getByLabelText(field), 'wishingwell://');

    expect(screen.queryByText('Paste an invite or list link from Wishing Well.')).toBeNull();
  });
});

describe('what lands after People is left, or its session ended', () => {
  const settle = () => act(() => jest.advanceTimersByTimeAsync(1500));
  const leaveWhilePressing = async (name: string | RegExp) => {
    await openAs(owner, '/people');
    await screen.findByText('Invite link');
    mock.network = 'offline';
    mock.delayMs = 600;
    await press('button', name);
    await press('button', 'Cleo');
    await settle();
  };

  it('tells a failed "Invite"', async () => {
    await leaveWhilePressing('Invite');

    expect(
      screen.getByText('No invite was shared. No network. Check the connection and try again.'),
    ).toBeOnTheScreen();
  });

  it('tells a failed "Revoke"', async () => {
    await leaveWhilePressing(/^Revoke the invite/);

    expect(
      screen.getByText(
        'It could not be confirmed that the invite was revoked. No network. Check the connection and try again.',
      ),
    ).toBeOnTheScreen();
  });

  it('opens no share sheet once the session that pressed "Invite" is over', async () => {
    const made = holdNextRead(invitesApi, 'createInvite');
    await openAs(owner, '/people');
    await screen.findByText('Invite link');
    await press('button', 'Invite');

    setSessionUserId(null);
    setSessionUserId(owner.id);
    await act(() => made.arrive());
    await settle();

    expect(Share.share).not.toHaveBeenCalled();
  });
});

// A list opened by link stays reachable for someone who is no contact of its owner.
describe('"Lists opened by link"', () => {
  const birthday = () => mock.db.lists.find((l) => l.title === 'Birthday')!;
  const opened = (id: string, title = 'Birthday') =>
    mock.db.list_link_access.push({
      list_id: mock.db.lists.find((l) => l.title === title)!.id,
      user_id: id,
      created_at: '',
    });
  const heading = () => screen.queryByRole('header', { name: 'Lists opened by link' });
  const openPeople = async (person: { id: string }) => {
    await openAs(person, '/people');
    await settle();
  };

  it('are under the name of the owner, and open that list alone', async () => {
    opened(stranger.id);
    await openPeople(stranger);

    expect(heading()).toBeOnTheScreen();
    expect(words()).not.toMatch(/Birthday in|1992/);
    await press('button', 'Anna, Birthday');
    await settle();

    expect(screen.getByRole('header', { name: 'Birthday' })).toBeOnTheScreen();
    expect(screen.getByText('Coffee grinder')).toBeOnTheScreen();
    expect(screen.queryByText('Cookbook')).toBeNull();
  });

  it('come before "No contacts yet", which would push them off a small screen', async () => {
    opened(stranger.id);

    await openPeople(stranger);

    const said = words();
    expect(said.indexOf('Lists opened by link')).toBeLessThan(said.indexOf('No contacts yet.'));
  });

  it('call the main list "All"', async () => {
    const main = mock.db.lists.find((l) => l.owner_id === owner.id && l.is_main)!;
    main.share = 'link';
    mock.db.list_link_access.push({ list_id: main.id, user_id: stranger.id, created_at: '' });

    await openPeople(stranger);

    expect(button('Anna, All')).toBeOnTheScreen();
  });

  it('are not listed for a contact, who is there already', async () => {
    opened(contact.id);

    await openPeople(contact);

    expect(heading()).toBeNull();
    expect(screen.getAllByRole('button', { name: /^Anna/ })).toHaveLength(1);
  });

  it('are not there for someone who has opened none, nor for the owner of the link', async () => {
    opened(stranger.id);

    await openPeople(owner);

    expect(heading()).toBeNull();
  });

  it.each([
    ['the link stops', () => (birthday().share = 'private')],
    [
      'the owner blocks',
      () => mock.db.blocks.push({ blocker_id: owner.id, blocked_id: stranger.id, created_at: '' }),
    ],
  ])('go when %s', async (_what, happen) => {
    opened(stranger.id);
    await openPeople(stranger);
    expect(button('Anna, Birthday')).toBeOnTheScreen();

    happen();
    await press('tab', 'Me');
    await press('tab', 'People');
    await settle();

    expect(screen.queryByRole('button', { name: /^Anna/ })).toBeNull();
    expect(heading()).toBeNull();
  });

  it('are listed once, however many others have opened the same link', async () => {
    opened(contact.id);
    opened(stranger.id);

    await openPeople(stranger);

    expect(screen.getAllByRole('button', { name: /^Anna/ })).toHaveLength(1);
  });

  it('leave out a list that is not shared by link any more, whatever is left behind', async () => {
    const main = mock.db.lists.find((l) => l.owner_id === owner.id && l.is_main)!;
    main.share = 'link';
    mock.db.list_link_access.push({ list_id: main.id, user_id: stranger.id, created_at: '' });
    opened(stranger.id);
    birthday().share = 'private';

    await openPeople(stranger);

    expect(screen.queryByRole('button', { name: 'Anna, Birthday' })).toBeNull();
    expect(button('Anna, All')).toBeOnTheScreen();
  });

  it('that could not be read are said so, with "Try again"', async () => {
    const real = linkAccess.fetchOpenedLists;
    let answer: typeof real = () => Promise.reject(new ApiError('network'));
    jest.spyOn(linkAccess, 'fetchOpenedLists').mockImplementation(() => answer());
    opened(stranger.id);

    await openPeople(stranger);

    expect(screen.getByText('No network. Check the connection and try again.')).toBeOnTheScreen();
    answer = real;
    await press('button', 'Try again');
    await settle();
    expect(button('Anna, Birthday')).toBeOnTheScreen();
  });

  it('go at once with a "Block" from the list itself', async () => {
    const read = jest.spyOn(linkAccess, 'fetchOpenedLists');
    opened(stranger.id);
    await openPeople(stranger);
    await press('button', 'Anna, Birthday');
    await settle();

    await askToBlock('Anna');
    // Gone at once, not only when the lists have been read again.
    read.mockRejectedValue(new ApiError('network'));
    await confirmBlock();
    await settle();

    expect(screen.queryByRole('button', { name: /^Anna/ })).toBeNull();
  });
});

describe('the birthday countdown over midnight', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mock.db.profiles.find((p) => p.id === contact.id)!.birthday = '1990-01-03';
    jest.setSystemTime(new Date(2027, 0, 2, 23, 59));
  });
  // No jest.useRealTimers() here: the screen is unmounted after this file's hooks, and with the
  // clock already real the case without network never ends. This is the last block of the file.
  const bo = () => screen.getByRole('button', { name: /^Bo/ }).props.accessibilityLabel;
  const openBefore = async () => {
    await openAs(owner, '/people');
    await settle();
    expect(bo()).toBe('Bo, Birthday in 1 day');
  };
  const nextMorning = () => jest.setSystemTime(new Date(2027, 0, 3, 9));

  it('moves on when the tab is shown again', async () => {
    await openBefore();

    await press('tab', 'Me');
    nextMorning();
    await press('tab', 'People');
    await settle();

    expect(bo()).toBe('Bo, Birthday today');
  });

  it('moves on when the app comes back to the front, also without network', async () => {
    await openBefore();

    await comeBack(() => {
      nextMorning();
      mock.network = 'offline';
    });

    expect(bo()).toBe('Bo, Birthday today');
  });

  it('moves on while the screen lies open', async () => {
    await openBefore();

    await act(() => jest.advanceTimersByTimeAsync(2 * 60_000));

    expect(bo()).toBe('Bo, Birthday today');
  });

  it('moves on also on their own page', async () => {
    await openAs(owner, `/person/${contact.id}`);
    await settle();
    expect(screen.getByText('Birthday in 1 day')).toBeOnTheScreen();

    await act(() => jest.advanceTimersByTimeAsync(2 * 60_000));

    expect(screen.getByText('Birthday today')).toBeOnTheScreen();
  });
});

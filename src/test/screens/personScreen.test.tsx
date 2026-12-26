// Someone's wishes as the person looking may see them, and reserving from there.
import { act, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import RootLayout from '@/app/_layout';
import { PersonScreen } from '@/components/people/PersonScreen';
import { ApiError } from '@/lib/api/errors';
import * as blocksApi from '@/lib/api/blocks';
import * as connectionsApi from '@/lib/api/connections';
import { canViewList, canViewWish } from '@/lib/api/mock/rules';
import { PEOPLE, SEED_CODES } from '@/lib/api/mock/seed';
import { mock } from '@/lib/api/mock/server';
import * as reservations from '@/lib/api/reservations';
import * as wishesApi from '@/lib/api/wishes';
import { i18n } from '@/lib/i18n';

import { askToBlock, blockQuestion, confirmBlock, hasBlocked, notBlocked } from '../helpers/block';
import { canStopAnswering } from '../helpers/neverAnswered';
import { button, openAs, reserveButton, words } from '../helpers/screenQueries';
import { freshApp, press, seededId } from '../helpers/setupScreens';
import { holdNextRead } from '../helpers/slowReads';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({ getPendingResultAsync: jest.fn(async () => null) }));

const { owner, contact, otherContact, stranger } = PEOPLE;

const reservedBy = (title: string) =>
  mock.db.reservations.find((row) => row.wish_id === seededId(title))?.reserved_by;

beforeAll(() => i18n.changeLanguage('en'));
beforeEach(freshApp);
afterEach(() => jest.restoreAllMocks());

describe("a person's wishes", () => {
  it('shows what is shared with me, the categories and who has reserved', async () => {
    await openAs(contact, `/person/${owner.id}`);

    expect(await screen.findByText("You're buying it")).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Anna' })).toBeOnTheScreen();
    expect(screen.getByText(/^Birthday/)).toBeOnTheScreen();
    expect(button('All I can see')).toBeSelected();
    expect(reserveButton('Reading lamp')).toBeEnabled();
    expect(reserveButton('Headphones')).toBeEnabled();
    expect(words()).not.toMatch(/Home decor|Present for Bo|Sofa|Journal|Ceramic|Who can see/);

    await press('button', 'Christmas');
    expect(screen.queryByText('Headphones')).toBeNull();
    expect(screen.getByText('Cookbook')).toBeOnTheScreen();
  });

  // The address can name one list, as a row under "Lists opened by link" does.
  it('shows nothing of a list in the address that is not shared with me', async () => {
    const hidden = mock.db.lists.find((l) => l.title === 'Present for Bo')!;

    await openAs(contact, `/person/${owner.id}?list=${hidden.id}`);

    expect(
      await screen.findByText('This link no longer works. Ask for a new one.'),
    ).toBeOnTheScreen();
    expect(words()).not.toMatch(/Present for Bo|Wool socks|Cookbook/);
  });

  it('takes a list in the address that is no id as none', async () => {
    await openAs(contact, `/person/${owner.id}?list=nonsense`);

    expect(await screen.findByText('Cookbook')).toBeOnTheScreen();
    expect(button('All I can see')).toBeSelected();
  });

  it('has one chip for everything, also for someone who shares "All"', async () => {
    await openAs(owner, `/person/${contact.id}`);
    await screen.findByText('Running shoes');

    expect(screen.getAllByRole('button', { name: 'All I can see' })).toHaveLength(1);
  });

  it('shows another contact "Reserved" without a way to take it', async () => {
    await openAs(otherContact, `/person/${owner.id}`);

    expect(await screen.findByText('Reserved')).toBeOnTheScreen();
    // The card itself opens the wish. Nothing to take it or give it up.
    expect(screen.queryByRole('button', { name: /(I'll buy it|Undo): Cookbook/ })).toBeNull();
    expect(reserveButton('Ceramic vase')).toBeEnabled();
  });

  const EVERYONE = [owner, contact, otherContact, stranger];
  const PAIRS = EVERYONE.flatMap((me) =>
    EVERYONE.filter((them) => them !== me).map((them) => [me.name, them.name, me, them] as const),
  );

  it.each(PAIRS)('shows %s only what %s shares with them', async (_me, _them, me, them) => {
    await openAs(me, `/person/${them.id}`);
    const theirs = mock.db.wishes.filter((wish) => wish.owner_id === them.id);
    const seen = theirs.filter((wish) => canViewWish(mock.db, me.id, wish.id));
    for (const wish of seen) expect(await screen.findByText(wish.title)).toBeOnTheScreen();
    await waitFor(() => expect(screen.queryByRole('progressbar')).toBeNull());

    const text = words();
    for (const wish of mock.db.wishes.filter((wish) => !seen.includes(wish))) {
      expect(text).not.toContain(wish.title);
    }
    // Whole lines: "Birthday" is a list, and "Birthday in 12 days" is not.
    const lines = text.split('\n');
    for (const list of mock.db.lists) {
      if (list.title && !canViewList(mock.db, me.id, list.id)) {
        expect(lines).not.toContain(list.title);
      }
    }
  });

  it('is not my own page: that has no sign of a reservation', async () => {
    const read = jest.spyOn(reservations, 'fetchReservations');
    await openAs(owner, `/person/${owner.id}`);

    expect(await screen.findByRole('button', { name: /^Cookbook/ })).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'All' })).toBeOnTheScreen();
    expect(words()).not.toMatch(/buying|I'll buy|Undo/);
    expect(read).not.toHaveBeenCalled();
  });

  it('says the same for someone I cannot see and someone who is not there', async () => {
    mock.db.blocks.push({ blocker_id: owner.id, blocked_id: contact.id, created_at: '' });
    await openAs(contact, `/person/${owner.id}`);
    expect(await screen.findByText('This person cannot be shown.')).toBeOnTheScreen();
    expect(words()).not.toContain('Anna');

    await act(() => router.replace({ pathname: '/person/[id]', params: { id: 'nonsense' } }));
    expect(await screen.findByText('This person cannot be shown.')).toBeOnTheScreen();
  });

  it('shows loading, then an error with "Try again"', async () => {
    const read = holdNextRead(wishesApi, 'fetchWishes');
    await openAs(contact, `/person/${owner.id}`);
    expect(screen.getByRole('progressbar')).toBeOnTheScreen();

    mock.network = 'failing';
    await act(() => read.arrive());
    expect(await screen.findByText('Something went wrong. Try again.')).toBeOnTheScreen();

    mock.network = 'online';
    await press('button', 'Try again');
    expect(await screen.findByText('Cookbook')).toBeOnTheScreen();
  });

  it('reserves and undoes', async () => {
    await openAs(contact, `/person/${owner.id}`);
    await screen.findByText("You're buying it");

    await press('button', "I'll buy it: Reading lamp");
    await waitFor(() => expect(screen.getAllByText("You're buying it")).toHaveLength(2));
    expect(reservedBy('Reading lamp')).toBe(contact.id);

    await press('button', 'Undo: Reading lamp');
    expect(
      await screen.findByRole('button', { name: "I'll buy it: Reading lamp" }),
    ).toBeOnTheScreen();
    expect(reservedBy('Reading lamp')).toBeUndefined();
  });

  it('keeps the buttons off until a slow new read has arrived', async () => {
    const read = holdNextRead(reservations, 'fetchReservations');
    const write = jest.spyOn(reservations, 'reserveWish');
    await openAs(contact, `/person/${owner.id}`);
    await waitFor(() => expect(read.started()).toBe(true));
    // The cards are there, and nothing is offered before it is known what is taken.
    expect(await screen.findByText('Cookbook')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /I'll buy it/ })).toBeNull();
    expect(words()).not.toMatch(/buying/);
    await act(() => read.arrive());
    await screen.findByRole('button', { name: "I'll buy it: Reading lamp" });

    read.holdAgain();
    await press('button', "I'll buy it: Reading lamp");
    await waitFor(() => expect(read.started()).toBe(true));
    await waitFor(() => expect(reserveButton('Reading lamp')).toBeDisabled());
    expect(reserveButton('Headphones')).toBeDisabled();
    expect(button('Undo: Cookbook')).toBeDisabled();
    await press('button', "I'll buy it: Reading lamp");
    expect(write).toHaveBeenCalledTimes(1);

    await act(() => read.arrive());
    expect(await screen.findByRole('button', { name: 'Undo: Reading lamp' })).toBeEnabled();
    expect(screen.queryByText('Someone got there first')).toBeNull();
  });

  it('keeps the buttons off while the reservation itself is slow to be written', async () => {
    const write = holdNextRead(reservations, 'reserveWish');
    await openAs(contact, `/person/${owner.id}`);
    await screen.findByRole('button', { name: "I'll buy it: Reading lamp" });

    await press('button', "I'll buy it: Reading lamp");

    await waitFor(() => expect(reserveButton('Reading lamp')).toBeDisabled());
    expect(reserveButton('Headphones')).toBeDisabled();
    expect(button('Undo: Cookbook')).toBeDisabled();
    await press('button', "I'll buy it: Reading lamp");
    expect(write.calls()).toBe(1);

    await act(() => write.arrive());
    expect(await screen.findByRole('button', { name: 'Undo: Reading lamp' })).toBeEnabled();
  });

  it('keeps the buttons off while what is taken is being read again for any reason', async () => {
    const read = holdNextRead(reservations, 'fetchReservations');
    await openAs(contact, `/person/${owner.id}`);
    await waitFor(() => expect(read.started()).toBe(true));
    await act(() => read.arrive());
    await screen.findByRole('button', { name: "I'll buy it: Reading lamp" });

    // Leaving and coming back reads again, with the last answer still on screen.
    await act(() => router.replace('/people'));
    read.holdAgain();
    await act(() => router.push({ pathname: '/person/[id]', params: { id: owner.id } }));
    await waitFor(() => expect(read.started()).toBe(true));

    expect(reserveButton('Reading lamp')).toBeDisabled();
    await act(() => read.arrive());
    await waitFor(() => expect(reserveButton('Reading lamp')).toBeEnabled());
  });

  it('offers nothing on a wish of my own, even if this screen is shown for me', async () => {
    // The routes never do this. It is the last guard if one of them forgets.
    mock.userId = owner.id;
    await renderRouter(
      { _layout: RootLayout, index: () => <PersonScreen personId={owner.id} /> },
      { initialUrl: '/' },
    );

    expect(await screen.findByText('Cookbook')).toBeOnTheScreen();
    await waitFor(() => expect(screen.queryByRole('progressbar')).toBeNull());
    expect(words()).not.toMatch(/buying|I'll buy|Undo|Reserved/);
  });

  it('keeps the buttons off when the new read fails, until "Try again" works', async () => {
    const read = holdNextRead(reservations, 'fetchReservations');
    await openAs(contact, `/person/${owner.id}`);
    await waitFor(() => expect(read.started()).toBe(true));
    await act(() => read.arrive());
    await screen.findByRole('button', { name: "I'll buy it: Reading lamp" });

    read.fail(new ApiError('network'));
    await press('button', "I'll buy it: Reading lamp");
    expect(
      await screen.findByText('No network. Showing what was loaded before.'),
    ).toBeOnTheScreen();
    expect(reserveButton('Reading lamp')).toBeDisabled();

    read.fail();
    await press('button', 'Try again');
    expect(await screen.findByRole('button', { name: 'Undo: Reading lamp' })).toBeEnabled();
  });

  it('says "Someone got there first", and shows it as reserved', async () => {
    await openAs(contact, `/person/${owner.id}`);
    await screen.findByText("You're buying it");
    mock.db.reservations.push({
      wish_id: seededId('Reading lamp'),
      reserved_by: otherContact.id,
      created_at: '',
    });

    await press('button', "I'll buy it: Reading lamp");

    expect(await screen.findByText('Someone got there first')).toBeOnTheScreen();
    expect(screen.getByText('Reserved')).toBeOnTheScreen();
    // The card itself opens the wish. Nothing to take it or give it up.
    expect(screen.queryByRole('button', { name: /(I'll buy it|Undo): Reading lamp/ })).toBeNull();
  });

  it('takes away a wish that was taken back while the screen was open', async () => {
    await openAs(contact, `/person/${owner.id}`);
    await screen.findByText("You're buying it");
    mock.db.wishes.find((w) => w.title === 'Headphones')!.audience = 'only_me';

    await press('button', "I'll buy it: Headphones");

    expect(await screen.findByText('You can no longer do that.')).toBeOnTheScreen();
    await waitFor(() => expect(screen.queryByText('Headphones')).toBeNull());
  });

  it('says there is nothing, the same whether something is hidden or not', async () => {
    mock.db.wishes.find((w) => w.title === 'Watering can')!.audience = 'only_me';
    await openAs(owner, `/person/${otherContact.id}`);

    expect(await screen.findByText('Nothing here yet.')).toBeOnTheScreen();
    expect(screen.getByText('What Cleo shares with you shows up here.')).toBeOnTheScreen();
    expect(words()).not.toContain('Watering');
  });

  it('does not say where an empty category’s wishes would show up', async () => {
    const christmas = mock.db.lists.find(
      (l) => l.owner_id === owner.id && l.title === 'Christmas',
    )!;
    mock.db.lists.push({ ...christmas, id: '00000000-0000-4000-8000-000000000001', title: 'Trip' });
    await openAs(contact, `/person/${owner.id}`);
    await screen.findByText('Cookbook');

    await press('button', 'Trip');

    expect(screen.getByText('Nothing here yet.')).toBeOnTheScreen();
    expect(screen.queryByText(/shows up here/)).toBeNull();
  });
});

describe('"Remove contact"', () => {
  const question =
    'Bo can no longer see anything you have shared, also through a link opened before, and you can no longer see what Bo shares. Reservations between you are removed. Someone who still has a link can open it again.';
  const connected = (a: string, b: string) =>
    mock.db.connections.some(
      (c) => (c.user_a === a && c.user_b === b) || (c.user_a === b && c.user_b === a),
    );
  const list = (ownerId: string, title: string | null) =>
    mock.db.lists.find((l) => l.owner_id === ownerId && l.title === title)!;
  const openedBy = (userId: string) =>
    mock.db.list_link_access.filter((row) => row.user_id === userId).map((row) => row.list_id);

  const ask = async () => {
    await openAs(owner, `/person/${contact.id}`);
    await screen.findByText('Running shoes');
    await press('button', 'Options for Bo');
    await press('button', 'Remove contact');
  };

  it('asks first, saying what goes with the contact', async () => {
    await ask();

    expect(screen.getByRole('header', { name: 'Remove Bo as a contact?' })).toBeOnTheScreen();
    expect(screen.getByText(question)).toBeOnTheScreen();
    await press('button', 'Cancel');
    expect(connected(owner.id, contact.id)).toBe(true);
  });

  it('ends the contact, the reservations and the link access both ways', async () => {
    const birthday = list(owner.id, 'Birthday').id;
    const boMain = list(contact.id, null);
    boMain.share = 'link';
    for (const [list_id, user_id] of [
      [birthday, contact.id],
      [boMain.id, owner.id],
    ]) {
      mock.db.list_link_access.push({ list_id, user_id, created_at: '' });
    }
    await ask();
    expect(reservedBy('Board game')).toBe(owner.id);

    await press('button', 'Remove contact');

    expect(await screen.findByRole('header', { name: 'People' })).toBeOnTheScreen();
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Bo/ })).toBeNull());
    expect(connected(owner.id, contact.id)).toBe(false);
    expect(connected(owner.id, otherContact.id)).toBe(true);
    expect(reservedBy('Board game')).toBeUndefined();
    expect(reservedBy('Cookbook')).toBeUndefined();
    expect(openedBy(contact.id)).toEqual([]);
    expect(openedBy(owner.id)).toEqual([]);
  });

  it('asks the same when nothing is reserved between the two', async () => {
    mock.db.reservations.length = 0;

    await ask();

    expect(screen.getByText(question)).toBeOnTheScreen();
  });

  it('stays and says so without network', async () => {
    await ask();
    mock.network = 'offline';

    await press('button', 'Remove contact');

    expect(
      await screen.findByText(
        'It could not be confirmed that Bo was removed. No network. Check the connection and try again.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Bo' })).toBeOnTheScreen();
    expect(connected(owner.id, contact.id)).toBe(true);
  });

  it('is told after the screen is left that it failed', async () => {
    await ask();
    mock.network = 'offline';
    mock.delayMs = 600;

    await press('button', 'Remove contact');
    await press('button', 'Back');
    await act(() => jest.advanceTimersByTimeAsync(1500));

    expect(
      screen.getByText(
        'It could not be confirmed that Bo was removed. No network. Check the connection and try again.',
      ),
    ).toBeOnTheScreen();
  });

  it('is not offered for someone who is not a contact', async () => {
    mock.db.lists.find((l) => l.owner_id === stranger.id && l.is_main)!.share = 'link';
    const listId = mock.db.lists.find((l) => l.owner_id === stranger.id && l.is_main)!.id;
    mock.db.list_link_access.push({ list_id: listId, user_id: owner.id, created_at: '' });

    await openAs(owner, `/person/${stranger.id}`);
    await screen.findByText('Tent');
    await press('button', 'Options for Dan');

    expect(button('Block')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Remove contact' })).toBeNull();
  });
});

describe('"Remove contact" whose answer is lost', () => {
  it('does not claim that the contact is still there', async () => {
    const real = connectionsApi.removeContact;
    jest.spyOn(connectionsApi, 'removeContact').mockImplementation(async (id) => {
      await real(id);
      throw new ApiError('network');
    });
    await openAs(owner, `/person/${contact.id}`);
    await screen.findByText('Running shoes');
    await press('button', 'Options for Bo');
    await press('button', 'Remove contact');

    await press('button', 'Remove contact');

    expect(await screen.findByText('This person cannot be shown.')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'It could not be confirmed that Bo was removed. No network. Check the connection and try again.',
      ),
    ).toBeOnTheScreen();
  });
});

describe('the contact menu', () => {
  const menu = 'Options for Anna';
  const settle = () => act(() => jest.advanceTimersByTimeAsync(1500));

  it('offers no "Remove contact" on the page a list link led to', async () => {
    await openAs(contact, `/l/${SEED_CODES.birthdayLink}`);
    await screen.findByText('Coffee grinder');
    await settle();
    await press('button', menu);

    expect(button('Block')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Remove contact' })).toBeNull();
  });

  it('says so when whether they are a contact cannot be read', async () => {
    jest.spyOn(connectionsApi, 'fetchContacts').mockRejectedValue(new ApiError('unknown'));
    await openAs(contact, `/person/${owner.id}`);

    expect(await screen.findByText('Something went wrong. Try again.')).toBeOnTheScreen();
    await press('button', menu);
    expect(screen.queryByRole('button', { name: 'Remove contact' })).toBeNull();
  });

  it('cannot be opened again while the removal is on its way', async () => {
    await openAs(contact, `/person/${owner.id}`);
    await screen.findByText('Cookbook');
    await press('button', menu);
    await press('button', 'Remove contact');
    mock.delayMs = 600;

    await press('button', 'Remove contact');
    await act(() => jest.advanceTimersByTimeAsync(50));

    expect(screen.getByRole('button', { name: menu })).toBeDisabled();
  });

  it('pulls no one to People when the removal lands under another screen', async () => {
    await openAs(contact, `/person/${owner.id}`);
    await screen.findByText('Cookbook');
    await press('button', menu);
    await press('button', 'Remove contact');
    mock.delayMs = 600;
    await press('button', 'Remove contact');

    await act(async () => router.navigate('/me'));
    await settle();

    expect(screen).toHavePathname('/me');
  });
});

describe('"Block"', () => {
  const settle = () => act(() => jest.advanceTimersByTimeAsync(1500));
  const lostAnswer = () => {
    const real = blocksApi.blockPerson;
    jest.spyOn(blocksApi, 'blockPerson').mockImplementation(async (id) => {
      await real(id);
      throw new ApiError('network');
    });
  };
  const ask = async () => {
    await openAs(owner, `/person/${contact.id}`);
    await screen.findByText('Running shoes');
    await askToBlock('Bo');
  };

  it('asks first, saying what goes and that they are not told', async () => {
    await ask();

    expect(screen.getByRole('header', { name: 'Block Bo?' })).toBeOnTheScreen();
    expect(screen.getByText(blockQuestion('Bo'))).toBeOnTheScreen();
    await press('button', 'Cancel');
    expect(hasBlocked(owner.id, contact.id)).toBe(false);
  });

  it('asks the same when nothing is reserved between the two', async () => {
    mock.db.reservations.length = 0;

    await ask();

    expect(screen.getByText(blockQuestion('Bo'))).toBeOnTheScreen();
  });

  it('blocks and leads to People, where they are gone', async () => {
    await ask();

    await confirmBlock();

    expect(await screen.findByRole('header', { name: 'People' })).toBeOnTheScreen();
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Bo/ })).toBeNull());
    expect(hasBlocked(owner.id, contact.id)).toBe(true);
    expect(reservedBy('Board game')).toBeUndefined();
    expect(reservedBy('Cookbook')).toBeUndefined();
  });

  it('shows them nowhere while what follows is still being read', async () => {
    const stop = canStopAnswering(connectionsApi, 'fetchContacts');
    await openAs(owner, '/people');
    await fireEvent.press(await screen.findByRole('button', { name: /^Bo/ }));
    await screen.findByText('Running shoes');
    await askToBlock('Bo');
    stop();

    await confirmBlock();
    await settle();

    expect(screen).toHavePathname('/people');
    expect(screen.queryByRole('button', { name: /^Bo/ })).toBeNull();
  });

  it('blocks the owner of a list opened by link, from that list', async () => {
    await openAs(stranger, `/l/${SEED_CODES.birthdayLink}`);
    await screen.findByText('Coffee grinder');
    await askToBlock('Anna');

    await confirmBlock();

    expect(await screen.findByRole('header', { name: 'People' })).toBeOnTheScreen();
    expect(hasBlocked(stranger.id, owner.id)).toBe(true);
    expect(mock.db.list_link_access).toEqual([]);
  });

  it('stays and says so without network', async () => {
    await ask();
    mock.network = 'offline';

    await confirmBlock();

    expect(await screen.findByText(notBlocked('Bo'))).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Bo' })).toBeOnTheScreen();
    expect(hasBlocked(owner.id, contact.id)).toBe(false);
  });

  it('claims nothing when the answer is lost, and says they cannot be shown', async () => {
    lostAnswer();
    await ask();

    await confirmBlock();

    expect(await screen.findByText('This person cannot be shown.')).toBeOnTheScreen();
    expect(screen.getByText(notBlocked('Bo'))).toBeOnTheScreen();
    expect(screen.queryByText('Running shoes')).toBeNull();
  });

  it('blocks once when it is pressed twice at once', async () => {
    const block = jest.spyOn(blocksApi, 'blockPerson');
    await ask();
    const confirm = screen.getAllByRole('button', { name: 'Block' }).at(-1)!;

    await act(async () => {
      confirm.props.onClick({});
      confirm.props.onClick({});
    });

    await waitFor(() => expect(hasBlocked(owner.id, contact.id)).toBe(true));
    expect(block).toHaveBeenCalledTimes(1);
  });

  it('cannot be asked for again while it is on its way', async () => {
    await ask();
    mock.delayMs = 600;

    await confirmBlock();
    await act(() => jest.advanceTimersByTimeAsync(50));

    expect(button('Options for Bo')).toBeDisabled();
    await settle();
  });

  it('is told after the screen is left that it failed', async () => {
    await ask();
    mock.network = 'offline';
    mock.delayMs = 600;

    await confirmBlock();
    await press('button', 'Back');
    await settle();

    expect(screen.getByText(notBlocked('Bo'))).toBeOnTheScreen();
  });

  it('does not move the person who has left when it goes through', async () => {
    await openAs(owner, '/people');
    await fireEvent.press(await screen.findByRole('button', { name: /^Bo/ }));
    await screen.findByText('Running shoes');
    await askToBlock('Bo');
    mock.delayMs = 600;
    await confirmBlock();
    await press('button', 'Back');
    await press('tab', 'Me');

    await settle();

    expect(screen.getByRole('header', { name: 'Me' })).toBeOnTheScreen();
    expect(hasBlocked(owner.id, contact.id)).toBe(true);
  });

  it('says nothing to the next person after a log out', async () => {
    await ask();
    mock.network = 'offline';
    mock.delayMs = 600;
    await confirmBlock();
    await act(async () => router.navigate('/me'));

    await press('button', 'Log out');
    await settle();

    expect(screen.queryByText(notBlocked('Bo'))).toBeNull();
    expect(screen.getByRole('button', { name: 'Send code' })).toBeOnTheScreen();
  });
});

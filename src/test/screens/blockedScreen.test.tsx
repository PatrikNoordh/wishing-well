// Me, "Blocked": the people I have blocked, and letting one of them in again.
import { act, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { fireEvent, screen } from 'expo-router/testing-library';

import * as blocksApi from '@/lib/api/blocks';
import { ApiError } from '@/lib/api/errors';
import { PEOPLE } from '@/lib/api/mock/seed';
import { mock } from '@/lib/api/mock/server';
import { i18n } from '@/lib/i18n';

import { askToBlock, confirmBlock } from '../helpers/block';
import { button, openAs, words } from '../helpers/screenQueries';
import { freshApp, press } from '../helpers/setupScreens';
import { holdNextRead } from '../helpers/slowReads';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({ getPendingResultAsync: jest.fn(async () => null) }));

const { owner, contact: bo, stranger: dan } = PEOPLE;
const nothingComesBack =
  'Nothing comes back: the contact, opened links, reservations and what was chosen to share stay removed.';
const notUnblocked =
  'It could not be confirmed that Bo was unblocked. No network. Check the connection and try again.';

const blocked = () => mock.db.blocks.map((row) => row.blocked_id);
const block = (id: string) =>
  mock.db.blocks.push({ blocker_id: owner.id, blocked_id: id, created_at: '' });
const settle = () => act(() => jest.advanceTimersByTimeAsync(1500));
const open = async () => {
  await openAs(owner, '/blocked');
  await settle();
};
const ask = async (name: string) => {
  await press('button', `Unblock ${name}`);
};
/** "Unblock" in the question, which lies over the list. */
const confirm = () => fireEvent.press(screen.getAllByRole('button', { name: /^Unblock$/ }).at(-1)!);

beforeAll(() => i18n.changeLanguage('en'));
beforeEach(freshApp);
afterEach(() => jest.restoreAllMocks());

describe('"Blocked"', () => {
  it('is reached from Me', async () => {
    await openAs(owner, '/me');

    await press('button', 'Blocked');

    expect(await screen.findByText('You have not blocked anyone.')).toBeOnTheScreen();
  });

  it('lists those I have blocked by name, never a birthday', async () => {
    block(bo.id);
    block(dan.id);

    await open();

    expect(screen.getByText('Bo')).toBeOnTheScreen();
    expect(screen.getByText('Dan')).toBeOnTheScreen();
    expect(words()).not.toMatch(/Birthday|1990/);
  });

  it('never lists who has blocked me', async () => {
    mock.db.blocks.push({ blocker_id: bo.id, blocked_id: owner.id, created_at: '' });

    await open();

    expect(screen.getByText('You have not blocked anyone.')).toBeOnTheScreen();
    expect(screen.queryByText('Bo')).toBeNull();
  });

  it('asks before "Unblock", saying that nothing comes back', async () => {
    block(bo.id);
    await open();

    await ask('Bo');

    expect(screen.getByRole('header', { name: 'Unblock Bo?' })).toBeOnTheScreen();
    expect(screen.getByText(nothingComesBack)).toBeOnTheScreen();
    await press('button', 'Cancel');
    expect(blocked()).toEqual([bo.id]);
  });

  it('unblocks that one and no other', async () => {
    block(bo.id);
    block(dan.id);
    await open();
    await ask('Bo');

    await confirm();
    await settle();

    expect(blocked()).toEqual([dan.id]);
    expect(screen.queryByText('Bo')).toBeNull();
    expect(screen.getByText('Dan')).toBeOnTheScreen();
  });

  it('keeps the name and says so without network', async () => {
    block(bo.id);
    await open();
    await ask('Bo');
    mock.network = 'offline';

    await confirm();
    await settle();

    expect(screen.getByText(notUnblocked)).toBeOnTheScreen();
    expect(screen.getByText('Bo')).toBeOnTheScreen();
    expect(blocked()).toEqual([bo.id]);
  });

  it('takes the name away when only the answer was lost', async () => {
    block(bo.id);
    const real = blocksApi.unblockPerson;
    jest.spyOn(blocksApi, 'unblockPerson').mockImplementation(async (id) => {
      await real(id);
      throw new ApiError('network');
    });
    await open();
    await ask('Bo');

    await confirm();
    await settle();

    expect(screen.getByText(notUnblocked)).toBeOnTheScreen();
    expect(screen.getByText('You have not blocked anyone.')).toBeOnTheScreen();
  });

  it('unblocks once when pressed twice at once, and no other while on its way', async () => {
    block(bo.id);
    block(dan.id);
    const unblock = jest.spyOn(blocksApi, 'unblockPerson');
    await open();
    await ask('Bo');
    mock.delayMs = 600;
    const sure = screen.getAllByRole('button', { name: /^Unblock$/ }).at(-1)!;

    await act(async () => {
      sure.props.onClick({});
      sure.props.onClick({});
    });

    expect(button('Unblock Bo')).toBeDisabled();
    expect(button('Unblock Dan')).toBeDisabled();
    await settle();
    expect(unblock).toHaveBeenCalledTimes(1);
  });

  it('is told after the screen is left that it failed', async () => {
    block(bo.id);
    await openAs(owner, '/me');
    await press('button', 'Blocked');
    await screen.findByText('Bo');
    await ask('Bo');
    mock.network = 'offline';
    mock.delayMs = 600;

    await confirm();
    await press('button', 'Back');
    await settle();

    expect(screen.getByText(notUnblocked)).toBeOnTheScreen();
  });

  it('says nothing to the next person after a log out', async () => {
    block(bo.id);
    await open();
    await ask('Bo');
    mock.network = 'offline';
    mock.delayMs = 600;
    await confirm();
    await act(async () => router.navigate('/me'));

    await press('button', 'Log out');
    await settle();

    expect(screen.queryByText(notUnblocked)).toBeNull();
    expect(screen.getByRole('button', { name: 'Send code' })).toBeOnTheScreen();
  });

  it('shows loading, then an error with "Try again"', async () => {
    block(bo.id);
    const read = holdNextRead(blocksApi, 'fetchBlockedPeople');
    await openAs(owner, '/blocked');
    expect(screen.getByRole('progressbar')).toBeOnTheScreen();

    mock.network = 'failing';
    await act(() => read.arrive());
    expect(await screen.findByText('Something went wrong. Try again.')).toBeOnTheScreen();

    mock.network = 'online';
    await press('button', 'Try again');
    await waitFor(() => expect(screen.getByText('Bo')).toBeOnTheScreen());
  });
});

// The read of the names that follows may be slow, or fail: nothing old is said meanwhile.
describe('"Blocked" before it has been read again', () => {
  const empty = 'You have not blocked anyone.';
  const openAgain = async () => {
    await act(async () => router.push('/blocked'));
    await settle();
  };

  it('never says that nobody is blocked right after a "Block"', async () => {
    await openAs(owner, `/person/${bo.id}`);
    await settle();
    // The first answer: nobody, read while nobody was blocked.
    await openAgain();
    expect(screen.getByText(empty)).toBeOnTheScreen();
    await act(async () => router.back());
    holdNextRead(blocksApi, 'fetchBlockedPeople');

    await askToBlock('Bo');
    await confirmBlock();
    await settle();
    expect(blocked()).toEqual([bo.id]);
    await openAgain();

    expect(screen.queryByText(empty)).toBeNull();
    expect(screen.getByRole('progressbar', { name: 'Loading' })).toBeOnTheScreen();
  });

  it('shows no name that "Unblock" has let in again', async () => {
    block(bo.id);
    const read = holdNextRead(blocksApi, 'fetchBlockedPeople');
    await openAs(owner, '/blocked');
    await settle();
    read.arrive();
    await settle();
    expect(screen.getByText('Bo')).toBeOnTheScreen();

    read.holdAgain();
    await ask('Bo');
    await confirm();
    await settle();

    expect(blocked()).toEqual([]);
    expect(screen.queryByText('Bo')).toBeNull();
  });
});

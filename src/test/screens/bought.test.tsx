// "Bought" and "Undo reservation" on Reserved. "Bought" is kept on the phone, per person: never
// shown to the next account, never sent anywhere, and cleared with the reservation it was for.
import { act } from '@testing-library/react-native';
import { router } from 'expo-router';
import { fireEvent, screen } from 'expo-router/testing-library';
import Storage from 'expo-sqlite/kv-store';

import { ApiError } from '@/lib/api/errors';
import { PEOPLE } from '@/lib/api/mock/seed';
import { mock } from '@/lib/api/mock/server';
import * as reservations from '@/lib/api/reservations';
import { BOUGHT_MARKS_MAX } from '@/lib/constants';
import { i18n } from '@/lib/i18n';

import { pull } from '../helpers/appState';
import { button, openAs, words } from '../helpers/screenQueries';
import { freshApp, press, seededId } from '../helpers/setupScreens';
import { holdNextRead } from '../helpers/slowReads';
import { settle } from '../helpers/twoPhones';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({ getPendingResultAsync: jest.fn(async () => null) }));

const { owner, contact, otherContact } = PEOPLE;

const NOT_SAVED = '“Bought” could not be saved on this phone.';
const NOT_READ = 'What you have marked as “Bought” could not be read on this phone.';
const ONLY_YOU = '“Bought” is only for you, on this phone. Others still see “Reserved”.';

const box = (title: string) => screen.getByRole('checkbox', { name: `Bought: ${title}` });
const mark = (title: string) => fireEvent.press(box(title));
const stored = (person: { id: string }) => Storage.getItemSync(`bought:${person.id}`);
const rowOf = (title: string) =>
  mock.db.reservations.find((row) => row.wish_id === seededId(title));
const reserve = (person: { id: string }, title: string, created_at = '2026-01-01T00:00:00Z') =>
  mock.db.reservations.push({ wish_id: seededId(title), reserved_by: person.id, created_at });
const unreserve = (title: string) =>
  mock.db.reservations.splice(mock.db.reservations.indexOf(rowOf(title)!), 1);

async function openReserved(person: { id: string } = contact) {
  const app = await openAs(person, '/reserved');
  await settle();
  await settle();
  return app;
}

async function go(path: '/developer' | '/me' | '/reserved') {
  await act(async () => router.navigate(path));
  await settle();
}

beforeAll(() => i18n.changeLanguage('en'));
beforeEach(() => {
  freshApp();
  Storage.clearSync();
});
afterEach(() => jest.restoreAllMocks());

describe('"Bought"', () => {
  it('is marked and taken back, per wish, and is still there after a new start', async () => {
    reserve(contact, 'Reading lamp');
    const app = await openReserved();
    expect(box('Cookbook')).not.toBeChecked();
    expect(screen.getByText(ONLY_YOU)).toBeOnTheScreen();

    await mark('Cookbook');
    expect(box('Cookbook')).toBeChecked();
    expect(box('Reading lamp')).not.toBeChecked();

    await app.unmount();
    await openReserved();
    expect(box('Cookbook')).toBeChecked();

    await mark('Cookbook');
    expect(box('Cookbook')).not.toBeChecked();
    expect(stored(contact)).toBe('[]');
  });

  it('stores ids and the time of the reservation only, and asks the server nothing', async () => {
    await openReserved();
    const before = JSON.stringify(mock.db);
    const calls = Object.keys(reservations).map((name) =>
      jest.spyOn(reservations, name as keyof typeof reservations),
    );

    await mark('Cookbook');
    await settle();

    expect(JSON.parse(stored(contact)!)).toEqual([
      { wish: seededId('Cookbook'), reserved: rowOf('Cookbook')!.created_at },
    ]);
    expect(JSON.stringify(mock.db)).toBe(before);
    calls.forEach((call) => expect(call).not.toHaveBeenCalled());
  });

  it('is never shown to the next account on the phone, and waits for its own', async () => {
    // Two people buying one wish cannot be, so the same wish passes from one to the other.
    await openReserved();
    await mark('Cookbook');
    const hers = rowOf('Cookbook')!;

    hers.reserved_by = otherContact.id;
    await go('/developer');
    await press('button', 'Cleo');
    await go('/reserved');
    expect(box('Cookbook')).not.toBeChecked();
    expect(stored(otherContact)).toBeNull();

    hers.reserved_by = contact.id;
    await go('/me');
    await press('button', 'Log out');
    await settle();
    await openReserved();
    expect(box('Cookbook')).toBeChecked();
  });

  it('shows the owner nothing of what others have marked', async () => {
    const app = await openReserved();
    await mark('Cookbook');
    await app.unmount();
    const read = jest.spyOn(Storage, 'getItemSync');

    await openReserved(owner);

    expect(box('Board game')).not.toBeChecked();
    expect(words()).not.toContain('Cookbook');
    const keys = read.mock.calls.map(([key]) => key).filter((key) => key.startsWith('bought:'));
    expect(new Set(keys)).toEqual(new Set([`bought:${owner.id}`]));
  });

  it('starts unmarked when the wish is reserved again after being undone elsewhere', async () => {
    await openReserved();
    await mark('Cookbook');

    const { created_at } = rowOf('Cookbook')!;
    unreserve('Cookbook');
    // A microsecond later, as the database tells them apart.
    reserve(contact, 'Cookbook', created_at.replace('Z', '001Z'));
    await pull();

    expect(box('Cookbook')).not.toBeChecked();
    await mark('Cookbook');
    expect(JSON.parse(stored(contact)!)).toHaveLength(1);
  });

  it('is kept while the wish is taken back, and back when it is shared again', async () => {
    await openReserved();
    await mark('Cookbook');
    const cookbook = mock.db.wishes.find((w) => w.title === 'Cookbook')!;
    const { audience } = cookbook;

    cookbook.audience = 'only_me';
    await pull();
    expect(screen.getByText('Nothing reserved yet.')).toBeOnTheScreen();
    expect(screen.queryByText(ONLY_YOU)).toBeNull();
    cookbook.audience = audience;
    await pull();

    expect(box('Cookbook')).toBeChecked();
  });

  it('is not wiped by a read that fails or comes back empty', async () => {
    const app = await openReserved();
    await mark('Cookbook');
    const kept = stored(contact);

    mock.network = 'offline';
    await pull();
    expect(box('Cookbook')).toBeChecked();
    await app.unmount();
    await openReserved();
    mock.network = 'online';
    const row = rowOf('Cookbook')!;
    unreserve('Cookbook');
    await pull();

    expect(screen.getByText('Nothing reserved yet.')).toBeOnTheScreen();
    expect(stored(contact)).toBe(kept);
    mock.db.reservations.push(row);
  });

  it('says so, and writes nothing, when the phone cannot read what is marked', async () => {
    const app = await openReserved();
    await mark('Cookbook');
    await app.unmount();
    jest.spyOn(Storage, 'getItemSync').mockImplementation(() => {
      throw new Error('unreadable');
    });
    const write = jest.spyOn(Storage, 'setItemSync');

    await openReserved();

    expect(screen.getByText(NOT_READ)).toBeOnTheScreen();
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.queryByText(ONLY_YOU)).toBeNull();
    await press('button', 'Undo reservation: Cookbook');
    await settle();
    expect(rowOf('Cookbook')).toBeUndefined();
    expect(write.mock.calls.filter(([key]) => key.startsWith('bought:'))).toEqual([]);
  });

  it('says so, and shows no mark, when the phone cannot save it', async () => {
    await openReserved();
    jest.spyOn(Storage, 'setItemSync').mockImplementation(() => {
      throw new Error('full');
    });

    await mark('Cookbook');

    expect(screen.getByText(NOT_SAVED)).toBeOnTheScreen();
    expect(box('Cookbook')).not.toBeChecked();
  });

  it.each([
    ['damaged', '[{"wish":"a"'],
    ['of another shape', '{"wish":1}'],
    ['a list of something else', '[1]'],
    ['from a later version, in a new form', '{"version":2,"marks":[]}'],
    ['from a later version, with more in a mark', '[{"wish":"a","reserved":"b","note":"c"}]'],
  ])('says so, and leaves alone, what is stored but %s', async (_what, value) => {
    Storage.setItemSync(`bought:${contact.id}`, value);
    await openReserved();

    expect(screen.getByText(NOT_READ)).toBeOnTheScreen();
    expect(screen.queryByRole('checkbox')).toBeNull();
    await press('button', 'Undo reservation: Cookbook');
    await settle();

    expect(rowOf('Cookbook')).toBeUndefined();
    expect(stored(contact)).toBe(value);
  });

  it('reads an empty value as nothing marked', async () => {
    Storage.setItemSync(`bought:${contact.id}`, '');
    await openReserved();

    await mark('Cookbook');

    expect(box('Cookbook')).toBeChecked();
  });

  it('keeps every mark when the read fails at the press', async () => {
    reserve(contact, 'Reading lamp');
    await openReserved();
    await mark('Cookbook');
    const kept = stored(contact);
    jest.spyOn(Storage, 'getItemSync').mockImplementationOnce(() => {
      throw new Error('unreadable');
    });

    await mark('Reading lamp');

    expect(stored(contact)).toBe(kept);
    expect(screen.getByText(NOT_SAVED)).toBeOnTheScreen();
  });

  it('says so when the read fails at the press that takes a tick away', async () => {
    await openReserved();
    await mark('Cookbook');
    jest.spyOn(Storage, 'getItemSync').mockImplementationOnce(() => {
      throw new Error('unreadable');
    });

    await mark('Cookbook');

    expect(screen.getByText(NOT_SAVED)).toBeOnTheScreen();
    expect(box('Cookbook')).toBeChecked();
  });

  it('keeps the box ticked when an untick cannot be saved', async () => {
    await openReserved();
    await mark('Cookbook');
    jest.spyOn(Storage, 'setItemSync').mockImplementation(() => {
      throw new Error('full');
    });

    await mark('Cookbook');

    expect(screen.getByText(NOT_SAVED)).toBeOnTheScreen();
    expect(box('Cookbook')).toBeChecked();
  });

  it('takes away its own message when a tick is saved, and no other', async () => {
    reserve(contact, 'Reading lamp');
    await openReserved();
    const write = jest.spyOn(Storage, 'setItemSync').mockImplementationOnce(() => {
      throw new Error('full');
    });
    await mark('Cookbook');
    await mark('Cookbook');
    expect(write).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(NOT_SAVED)).toBeNull();

    mock.network = 'offline';
    await press('button', 'Undo reservation: Cookbook');
    await settle();
    await mark('Reading lamp');

    expect(screen.getByText('No network. Check the connection and try again.')).toBeOnTheScreen();
  });

  it('keeps no more than so many marks, the newest ones', async () => {
    const old = Array.from({ length: BOUGHT_MARKS_MAX }, (_, i) => ({
      wish: `old-${i}`,
      reserved: '',
    }));
    Storage.setItemSync(`bought:${contact.id}`, JSON.stringify(old));
    await openReserved();

    await mark('Cookbook');

    const marks = JSON.parse(stored(contact)!);
    expect(marks).toHaveLength(BOUGHT_MARKS_MAX);
    expect(marks[0].wish).toBe('old-1');
    expect(marks.at(-1).wish).toBe(seededId('Cookbook'));
  });

  it('drops an old mark before one that is on the list, however long ago that was', async () => {
    reserve(contact, 'Reading lamp');
    const lamp = { wish: seededId('Reading lamp'), reserved: rowOf('Reading lamp')!.created_at };
    const old = Array.from({ length: BOUGHT_MARKS_MAX - 1 }, (_, i) => ({
      wish: `old-${i}`,
      reserved: '',
    }));
    Storage.setItemSync(`bought:${contact.id}`, JSON.stringify([lamp, ...old]));
    await openReserved();

    await mark('Cookbook');

    expect(box('Reading lamp')).toBeChecked();
    expect(box('Cookbook')).toBeChecked();
    const marks = JSON.parse(stored(contact)!);
    expect(marks).toHaveLength(BOUGHT_MARKS_MAX);
    expect(marks[1].wish).toBe('old-1');
  });
});

describe('"Undo reservation"', () => {
  const undo = () => press('button', 'Undo reservation: Cookbook');

  it('takes the wish off the list and clears its "Bought"', async () => {
    await openReserved();
    await mark('Cookbook');

    await undo();
    await settle();

    expect(rowOf('Cookbook')).toBeUndefined();
    expect(screen.getByText('Nothing reserved yet.')).toBeOnTheScreen();
    expect(stored(contact)).toBe('[]');
  });

  it('clears the mark also when undone from the wish’s own screen', async () => {
    await openReserved();
    await mark('Cookbook');

    await press('button', /^Cookbook/);
    await settle();
    await press('button', 'Undo: Cookbook');
    await settle();

    expect(stored(contact)).toBe('[]');
  });

  it('writes once however often it is pressed', async () => {
    const write = jest.spyOn(reservations, 'unreserveWish');
    await openReserved();
    const pressed = button('Undo reservation: Cookbook');

    await act(async () => {
      pressed.props.onClick({});
      pressed.props.onClick({});
    });
    await settle();

    expect(write).toHaveBeenCalledTimes(1);
  });

  it('is off while it is on its way', async () => {
    const held = holdNextRead(reservations, 'unreserveWish');
    reserve(contact, 'Reading lamp');
    await openReserved();

    await undo();
    await settle();

    expect(button('Undo reservation: Cookbook')).toBeDisabled();
    expect(button('Undo reservation: Reading lamp')).toBeDisabled();
    await act(() => held.arrive());
  });

  it('is off while the list is read again', async () => {
    const held = holdNextRead(reservations, 'fetchMyReservations');
    await openReserved();
    await act(() => held.arrive());
    await settle();
    expect(button('Undo reservation: Cookbook')).toBeEnabled();
    held.holdAgain();

    await pull();

    expect(button('Undo reservation: Cookbook')).toBeDisabled();
    await act(() => held.arrive());
    await settle();
    expect(button('Undo reservation: Cookbook')).toBeEnabled();
  });

  it('is off after a read that failed, until one succeeds', async () => {
    await openReserved();
    mock.network = 'offline';

    await pull();

    expect(button('Undo reservation: Cookbook')).toBeDisabled();
    mock.network = 'online';
    await press('button', 'Try again');
    await settle();
    expect(button('Undo reservation: Cookbook')).toBeEnabled();
  });

  // The server has undone it, and the answer is still on its way when the wish is reserved anew.
  it('takes no newer mark with it when its answer is late', async () => {
    const held = holdNextRead(reservations, 'unreserveWish');
    await openReserved();
    await mark('Cookbook');
    await undo();
    await settle();
    held.answer();
    await settle();
    reserve(contact, 'Cookbook', '2026-06-01T00:00:00Z');
    await go('/developer');
    await press('button', 'Cleo');
    await settle();
    await press('button', 'Anna');
    await go('/me');
    await press('button', 'Log out');
    await settle();
    await openReserved();
    await mark('Cookbook');

    await act(() => held.arrive());
    await settle();

    expect(JSON.parse(stored(contact)!)).toEqual([
      { wish: seededId('Cookbook'), reserved: '2026-06-01T00:00:00Z' },
    ]);
  });

  it('says nothing to the next account when it fails late', async () => {
    const held = holdNextRead(reservations, 'unreserveWish');
    await openReserved();
    await mark('Cookbook');
    await undo();
    await settle();
    await go('/developer');
    await press('button', 'Anna');
    await go('/reserved');
    mock.network = 'offline';

    await act(() => held.arrive());
    await settle();

    expect(screen.queryByText(/confirmed|No network\. Check/)).toBeNull();
    expect(stored(contact)).toContain(seededId('Cookbook'));
  });

  it('keeps the card and the mark, and says why, when it does not go through', async () => {
    await openReserved();
    await mark('Cookbook');
    mock.network = 'offline';

    await undo();
    await settle();

    expect(screen.getByText('No network. Check the connection and try again.')).toBeOnTheScreen();
    expect(box('Cookbook')).toBeChecked();
  });

  it('says it could not be confirmed, with the name, after the tab is left', async () => {
    const held = holdNextRead(reservations, 'unreserveWish');
    await openReserved();
    await undo();
    await settle();
    await go('/me');
    mock.network = 'offline';

    await act(() => held.arrive());
    await settle();

    expect(
      screen.getByText(/could not be confirmed that you are no longer buying “Cookbook”/),
    ).toBeOnTheScreen();
  });

  it('counts as done when the answer is lost but the reservation is gone', async () => {
    const { unreserveWish } = reservations;
    jest.spyOn(reservations, 'unreserveWish').mockImplementation(async (id) => {
      await unreserveWish(id);
      throw new ApiError('network');
    });
    await openReserved();
    await mark('Cookbook');

    await undo();
    await settle();

    expect(screen.queryByText(/No network/)).toBeNull();
    expect(stored(contact)).toBe('[]');
  });

  it('clears the mark of the one who asked, when the account has changed meanwhile', async () => {
    const held = holdNextRead(reservations, 'unreserveWish');
    await openReserved();
    await mark('Cookbook');
    Storage.setItemSync(`bought:${otherContact.id}`, stored(contact)!);
    await undo();
    await settle();
    await go('/developer');
    await press('button', 'Cleo');

    await act(() => held.arrive());
    await settle();

    expect(stored(contact)).toBe('[]');
    expect(stored(otherContact)).toContain(seededId('Cookbook'));
  });
});

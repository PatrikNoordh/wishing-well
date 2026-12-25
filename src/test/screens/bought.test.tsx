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

    unreserve('Cookbook');
    reserve(contact, 'Cookbook', '2026-06-01T00:00:00Z');
    await pull();

    expect(box('Cookbook')).not.toBeChecked();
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

  it.each(['not json', '{"wish":1}', '[1]', ''])('reads %p as nothing marked', async (value) => {
    Storage.setItemSync(`bought:${contact.id}`, value);
    await openReserved();

    expect(box('Cookbook')).not.toBeChecked();
    await mark('Cookbook');
    expect(box('Cookbook')).toBeChecked();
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

// A reservation is not done until the reservations have been read again. Otherwise a second
// press during a slow read tells the one who holds it that someone got there first.
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { AppProviders } from '@/components/AppProviders';
import { useReservations, useReserveWish, useUnreserveWish } from '@/hooks/useReservations';
import { PEOPLE } from '@/lib/api/mock/seed';
import { mock, resetMock } from '@/lib/api/mock/server';
import * as reservations from '@/lib/api/reservations';

import { holdNextRead } from '../helpers/slowReads';

const { owner, contact } = PEOPLE;
const FLUSH_MS = 20;

const seeded = (title: string) => mock.db.wishes.find((w) => w.title === title)!.id;
const held = (wishId: string) => mock.db.reservations.some((row) => row.wish_id === wishId);
// A reservation is written for a wish: its id and whose it is.
const target = (id: string) => mock.db.wishes.find((w) => w.id === id)!;

describe('a reservation on its way', () => {
  beforeEach(() => {
    resetMock();
    mock.delayMs = 0;
    mock.userId = contact.id;
  });
  afterEach(() => jest.restoreAllMocks());

  // Bo reserves the sofa, undoes the cookbook, and is refused one that someone else took.
  it.each([
    ['reserving', useReserveWish, 'Sofa'],
    ['undoing', useUnreserveWish, 'Cookbook'],
    ['a refused reservation', useReserveWish, 'Cookbook'],
  ] as const)('%s is pending until the new read has arrived', async (name, useWrite, title) => {
    const wishId = seeded(title);
    mock.db.lists.find((l) => l.owner_id === owner.id && l.is_main)!.share = 'contacts';
    if (name === 'a refused reservation') mock.db.reservations[0].reserved_by = owner.id;
    const read = holdNextRead(reservations, 'fetchReservations');
    const { result } = await renderHook(
      () => ({ theirs: useReservations(owner.id), write: useWrite() }),
      { wrapper: AppProviders },
    );
    await waitFor(() => expect(read.started()).toBe(true));
    await act(() => read.arrive());
    await waitFor(() => expect(result.current.theirs.data).toBeDefined());

    read.holdAgain();
    await act(async () => result.current.write.mutate(target(wishId)));
    await waitFor(() => expect(read.started()).toBe(true));

    // The server has answered the write, and only the read is left.
    expect(held(wishId)).toBe(name !== 'undoing');
    // Long enough for a finished write to be reported as such.
    await act(() => new Promise((resolve) => setTimeout(resolve, FLUSH_MS)));
    expect(result.current.write.isPending).toBe(true);

    await act(() => read.arrive());
    await waitFor(() => expect(result.current.write.isPending).toBe(false));
  });
});

import { useQueryClient } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { AppProviders } from '@/components/AppProviders';
import { useAuth } from '@/contexts/AuthContext';
import { useCreateInvite } from '@/hooks/useInvites';
import { usePhotoUrl } from '@/hooks/usePhotos';
import { useReservations, useReserveWish } from '@/hooks/useReservations';
import { useCreateWish, useWishes } from '@/hooks/useWishes';
import { PEOPLE } from '@/lib/api/mock/seed';
import { mock, resetMock } from '@/lib/api/mock/server';
import { takeAfterSignIn, keepAfterSignIn } from '@/lib/afterSignIn';
import { queryKeys } from '@/lib/queryKeys';
import { keepRecoveredPhoto, peekRecoveredPhoto } from '@/lib/recoveredPhoto';

const { owner, contact, stranger } = PEOPLE;
const DELAY_MS = 500;
// A reservation is written for a wish: its id and whose it is.
const target = (id: string) => mock.db.wishes.find((w) => w.id === id)!;

// One hook that stays mounted, as a screen would.
function useScreen() {
  const auth = useAuth();
  return {
    ...auth,
    client: useQueryClient(),
    wishes: useWishes(owner.id),
    reservations: useReservations(owner.id),
    create: useCreateWish(),
    reserve: useReserveWish(),
    invite: useCreateInvite(),
  };
}

// The providers remount what is below them on a switch, so the hook is read through `result`.
const renderScreen = () => renderHook(useScreen, { wrapper: AppProviders });

describe('switching person', () => {
  beforeEach(() => {
    resetMock();
    mock.delayMs = 0;
  });
  afterEach(() => jest.useRealTimers());

  it("never shows the last person's data", async () => {
    const { result } = await renderScreen();
    await waitFor(() => expect(result.current.wishes.data).toHaveLength(8));
    await act(() => result.current.invite.mutateAsync());

    mock.delayMs = DELAY_MS;
    await act(() => result.current.switchUser(stranger.id));

    expect(result.current.userId).toBe(stranger.id);
    expect(result.current.wishes.data).toBeUndefined();
    expect(result.current.invite.data).toBeUndefined();
    const cache = result.current.client.getQueryCache();
    expect(cache.findAll({ queryKey: queryKeys.all(owner.id) })).toEqual([]);
  });

  it('takes no waiting link and no held photo over to the next person', async () => {
    const { result } = await renderScreen();
    keepAfterSignIn('/add');
    keepRecoveredPhoto({ uri: 'file:///photo.jpg' });

    await act(() => result.current.switchUser(stranger.id));

    expect(takeAfterSignIn()).toBeNull();
    expect(peekRecoveredPhoto()).toBeNull();
  });

  it('keeps what is read when the same person is chosen again', async () => {
    const { result } = await renderScreen();
    await waitFor(() => expect(result.current.wishes.data).toHaveLength(8));

    // Nothing could be read again in time, so what is shown was never thrown away.
    mock.delayMs = DELAY_MS;
    await act(() => result.current.switchUser(owner.id));

    expect(result.current.wishes.data).toHaveLength(8);
  });

  it('drops an answer that was still on its way', async () => {
    jest.useFakeTimers();
    mock.delayMs = DELAY_MS;
    const { result } = await renderScreen();
    expect(result.current.wishes.data).toBeUndefined();

    // The owner's request is out; the stranger's own answer takes longer.
    mock.delayMs = DELAY_MS * 2;
    await act(() => result.current.switchUser(stranger.id));
    await act(() => jest.advanceTimersByTimeAsync(DELAY_MS));
    expect(result.current.wishes.data).toBeUndefined();

    await act(() => jest.advanceTimersByTimeAsync(DELAY_MS));
    await waitFor(() => expect(result.current.wishes.data).toEqual([]));
  });

  it('asks for no photo when a wish has none', async () => {
    const { result } = await renderHook(() => usePhotoUrl(null), { wrapper: AppProviders });
    expect(result.current.fetchStatus).toBe('idle');
    expect(result.current.data).toBeUndefined();
  });

  it('shows a new wish and a reservation without asking again by hand', async () => {
    const { result } = await renderScreen();
    await waitFor(() => expect(result.current.wishes.data).toHaveLength(8));
    await act(() => result.current.create.mutateAsync({ title: 'Kite' }));
    await waitFor(() => expect(result.current.wishes.data?.[0]?.title).toBe('Kite'));

    await act(() => result.current.switchUser(contact.id));
    await waitFor(() => expect(result.current.reservations.data).toHaveLength(1));
    await waitFor(() => expect(result.current.wishes.data).toBeDefined());
    const free = result.current.wishes.data?.find((w) => w.title === 'Headphones');
    await act(() => result.current.reserve.mutateAsync(target(free?.id ?? '')));
    await waitFor(() => expect(result.current.reservations.data).toHaveLength(2));
  });
});

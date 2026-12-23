// What each change makes the app read again. Every hook stays mounted, as the screens under
// the one that made the change do.
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { AppProviders } from '@/components/AppProviders';
import { useBlockPerson, useBlocks, useUnblockPerson } from '@/hooks/useBlocks';
import { useContacts, useRemoveContact } from '@/hooks/useContacts';
import { useAcceptInvite, useCreateInvite, useInvites, useRevokeInvite } from '@/hooks/useInvites';
import { useAddListItem, useListItems } from '@/hooks/useListItems';
import { useOpenListLink } from '@/hooks/useOpenListLink';
import { useProfile, useUpdateProfile } from '@/hooks/useProfile';
import {
  useMyReservations,
  useReservations,
  useReserveWish,
  useUnreserveWish,
} from '@/hooks/useReservations';
import { useCreateWish, useUpdateWish, useWish, useWishes } from '@/hooks/useWishes';
import { PEOPLE, SEED_CODES } from '@/lib/api/mock/seed';
import { mock, resetMock } from '@/lib/api/mock/server';

const { owner, contact, stranger } = PEOPLE;

async function screenAs<T>(person: { id: string }, useScreen: () => T) {
  mock.userId = person.id;
  const { result } = await renderHook(useScreen, { wrapper: AppProviders });
  return result;
}

const seeded = (title: string) => mock.db.wishes.find((w) => w.title === title)!.id;
const titles = (wishes?: { title: string }[]) => wishes?.map((w) => w.title).sort();

describe('after a change, what is on screen is read again', () => {
  beforeEach(() => {
    resetMock();
    mock.delayMs = 0;
  });

  it('removing a contact takes their wishes and reservations off the screen', async () => {
    const screen = await screenAs(owner, () => ({
      contacts: useContacts(),
      wishes: useWishes(contact.id),
      mine: useMyReservations(),
      remove: useRemoveContact(),
    }));
    await waitFor(() => expect(screen.current.wishes.data).toHaveLength(2));
    await waitFor(() => expect(screen.current.mine.data).toHaveLength(1));

    await act(() => screen.current.remove.mutateAsync(contact.id));

    await waitFor(() => expect(screen.current.wishes.data).toEqual([]));
    expect(screen.current.contacts.data).toHaveLength(1);
    expect(screen.current.mine.data).toEqual([]);
  });

  it('blocking takes their wishes off the screen, unblocking brings a public list back', async () => {
    mock.db.lists.find((l) => l.owner_id === contact.id && l.is_main)!.share = 'public';
    const screen = await screenAs(owner, () => ({
      wishes: useWishes(contact.id),
      blocks: useBlocks(),
      block: useBlockPerson(),
      unblock: useUnblockPerson(),
    }));
    await waitFor(() => expect(screen.current.wishes.data).toHaveLength(2));

    await act(() => screen.current.block.mutateAsync(contact.id));
    await waitFor(() => expect(screen.current.wishes.data).toEqual([]));
    await waitFor(() => expect(screen.current.blocks.data).toHaveLength(1));

    await act(() => screen.current.unblock.mutateAsync(contact.id));
    await waitFor(() => expect(screen.current.wishes.data).toHaveLength(2));
    expect(screen.current.blocks.data).toEqual([]);
  });

  it('opening a list link shows the list', async () => {
    const screen = await screenAs(stranger, () => ({
      wishes: useWishes(owner.id),
      open: useOpenListLink(),
    }));
    await waitFor(() => expect(screen.current.wishes.data).toEqual([]));

    await act(() => screen.current.open.mutateAsync(SEED_CODES.birthdayLink));

    await waitFor(() => expect(titles(screen.current.wishes.data)).toEqual(['Coffee grinder']));
  });

  it('accepting an invite shows the new contact', async () => {
    const screen = await screenAs(stranger, () => ({
      contacts: useContacts(),
      accept: useAcceptInvite(),
    }));
    await waitFor(() => expect(screen.current.contacts.data).toEqual([]));

    await act(() => screen.current.accept.mutateAsync(SEED_CODES.inviteFromOwner));

    await waitFor(() => expect(screen.current.contacts.data).toHaveLength(1));
  });

  it('making and revoking an invite updates the open invites', async () => {
    const screen = await screenAs(owner, () => ({
      invites: useInvites(),
      create: useCreateInvite(),
      revoke: useRevokeInvite(),
    }));
    await waitFor(() => expect(screen.current.invites.data).toHaveLength(1));

    await act(() => screen.current.create.mutateAsync());
    await waitFor(() => expect(screen.current.invites.data).toHaveLength(2));

    await act(() => screen.current.revoke.mutateAsync(screen.current.invites.data![0].id));
    await waitFor(() => expect(screen.current.invites.data).toHaveLength(1));
  });

  it('a new and a changed wish show', async () => {
    const sofa = seeded('Sofa');
    const screen = await screenAs(owner, () => ({
      wishes: useWishes(owner.id),
      sofa: useWish(sofa),
      create: useCreateWish(),
      update: useUpdateWish(),
    }));
    await waitFor(() => expect(screen.current.wishes.data).toHaveLength(8));
    await waitFor(() => expect(screen.current.sofa.data).toBeDefined());

    await act(() => screen.current.create.mutateAsync({ title: 'Kite' }));
    await waitFor(() => expect(screen.current.wishes.data).toHaveLength(9));

    await act(() =>
      screen.current.update.mutateAsync({ wishId: sofa, changes: { title: 'Armchair' } }),
    );
    await waitFor(() => expect(screen.current.sofa.data?.title).toBe('Armchair'));
    expect(titles(screen.current.wishes.data)).toContain('Armchair');
  });

  it('a wish put in a category and a changed name show', async () => {
    const sofa = seeded('Sofa');
    const christmas = mock.db.lists.find((l) => l.title === 'Christmas')!.id;
    const screen = await screenAs(owner, () => ({
      items: useListItems(owner.id),
      profile: useProfile(owner.id),
      add: useAddListItem(),
      rename: useUpdateProfile(),
    }));
    await waitFor(() => expect(screen.current.items.data).toBeDefined());
    await waitFor(() => expect(screen.current.profile.data).toBeDefined());
    const before = screen.current.items.data!.length;

    await act(() => screen.current.add.mutateAsync({ list_id: christmas, wish_id: sofa }));
    await waitFor(() => expect(screen.current.items.data).toHaveLength(before + 1));

    await act(() => screen.current.rename.mutateAsync({ display_name: 'Ann' }));
    await waitFor(() => expect(screen.current.profile.data?.display_name).toBe('Ann'));
  });

  it('reserving and undoing it show', async () => {
    const vase = seeded('Running shoes');
    const screen = await screenAs(owner, () => ({
      theirs: useReservations(contact.id),
      mine: useMyReservations(),
      reserve: useReserveWish(),
      undo: useUnreserveWish(),
    }));
    await waitFor(() => expect(screen.current.theirs.data).toHaveLength(1));
    await waitFor(() => expect(screen.current.mine.data).toHaveLength(1));

    await act(() => screen.current.reserve.mutateAsync(vase));
    await waitFor(() => expect(screen.current.theirs.data).toHaveLength(2));
    await waitFor(() => expect(screen.current.mine.data).toHaveLength(2));

    await act(() => screen.current.undo.mutateAsync(vase));
    await waitFor(() => expect(screen.current.theirs.data).toHaveLength(1));
    await waitFor(() => expect(screen.current.mine.data).toHaveLength(1));
  });

  it('a refused reservation reads again what may be shared no longer', async () => {
    const screen = await screenAs(contact, () => ({
      wishes: useWishes(owner.id),
      reserve: useReserveWish(),
    }));
    await waitFor(() => expect(screen.current.wishes.data).toHaveLength(3));
    const lamp = seeded('Reading lamp');
    // Meanwhile the owner stops sharing "Christmas".
    mock.db.lists.find((l) => l.title === 'Christmas')!.share = 'private';

    await act(() => expect(screen.current.reserve.mutateAsync(lamp)).rejects.toThrow());

    await waitFor(() => expect(titles(screen.current.wishes.data)).toEqual(['Headphones']));
  });
});

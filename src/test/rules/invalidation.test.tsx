// What each change makes the app read again. Every hook stays mounted, as the screens under
// the one that made the change do.
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { useState } from 'react';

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
import { useMyAudiences } from '@/hooks/useMyAudiences';
import { usePhotoUrl } from '@/hooks/usePhotos';
import { useCreateWish, useDeleteWish, useUpdateWish, useWish, useWishes } from '@/hooks/useWishes';
import * as blocksApi from '@/lib/api/blocks';
import * as connectionsApi from '@/lib/api/connections';
import { ApiError } from '@/lib/api/errors';
import * as acceptInviteApi from '@/lib/api/acceptInvite';
import * as invitesApi from '@/lib/api/invites';
import * as listItemsApi from '@/lib/api/listItems';
import { PEOPLE, SEED_CODES } from '@/lib/api/mock/seed';
import { mock, resetMock } from '@/lib/api/mock/server';
import * as openListLinkApi from '@/lib/api/openListLink';
import * as photosApi from '@/lib/api/photos';
import * as profilesApi from '@/lib/api/profiles';
import * as reservationsApi from '@/lib/api/reservations';
import * as wishesApi from '@/lib/api/wishes';

import { canStopAnswering } from '../helpers/neverAnswered';
import { holdNextRead } from '../helpers/slowReads';

const { owner, contact, stranger } = PEOPLE;

async function screenAs<T>(person: { id: string }, useScreen: () => T) {
  mock.userId = person.id;
  const { result } = await renderHook(useScreen, { wrapper: AppProviders });
  return result;
}

const seeded = (title: string) => mock.db.wishes.find((w) => w.title === title)!.id;
const titles = (wishes?: { title: string }[]) => wishes?.map((w) => w.title).sort();
// A reservation is written for a wish: its id and whose it is.
const target = (id: string) => mock.db.wishes.find((w) => w.id === id)!;

describe('after a change, what is on screen is read again', () => {
  beforeEach(() => {
    resetMock();
    mock.delayMs = 0;
  });
  afterEach(() => jest.restoreAllMocks());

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

  it('removing a contact drops what is cached about them before the new reads land', async () => {
    const stops = [
      canStopAnswering(connectionsApi, 'fetchContacts'),
      canStopAnswering(profilesApi, 'fetchProfile'),
      canStopAnswering(wishesApi, 'fetchWishes'),
      canStopAnswering(reservationsApi, 'fetchMyReservations'),
    ];
    const screen = await screenAs(owner, () => ({
      contacts: useContacts(),
      profile: useProfile(contact.id),
      wishes: useWishes(contact.id),
      mine: useMyReservations(),
      remove: useRemoveContact(),
    }));
    await waitFor(() => expect(screen.current.contacts.data).toHaveLength(2));
    await waitFor(() => expect(screen.current.profile.data).toBeDefined());
    await waitFor(() => expect(screen.current.wishes.data).toHaveLength(2));
    await waitFor(() => expect(screen.current.mine.data).toHaveLength(1));
    stops.forEach((stop) => stop());

    await act(() => screen.current.remove.mutateAsync(contact.id));

    await waitFor(() => expect(screen.current.contacts.data).toBeUndefined());
    expect(screen.current.profile.data).toBeUndefined();
    expect(screen.current.wishes.data).toBeUndefined();
    expect(screen.current.mine.data).toBeUndefined();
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
      update: useUpdateWish({ wishId: sofa }),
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

    await act(() => screen.current.reserve.mutateAsync(target(vase)));
    await waitFor(() => expect(screen.current.theirs.data).toHaveLength(2));
    await waitFor(() => expect(screen.current.mine.data).toHaveLength(2));

    await act(() => screen.current.undo.mutateAsync(target(vase)));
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

    await act(() => expect(screen.current.reserve.mutateAsync(target(lamp))).rejects.toThrow());

    await waitFor(() => expect(titles(screen.current.wishes.data)).toEqual(['Headphones']));
  });
});

type Query = { data?: unknown };
type Run = () => Promise<unknown>;

const christmas = () => mock.db.lists.find((l) => l.title === 'Christmas')!.id;

// Each hook that writes, with a read it must make again. `write` names what the hook calls.
type Change = {
  who?: { id: string };
  read: [object, string];
  write: [object, string];
  setUp?: () => void;
  use: () => { read: Query; run: Run };
};

const CHANGES: Record<string, Change> = {
  'making a wish': {
    read: [wishesApi, 'fetchWishes'],
    write: [wishesApi, 'createWish'],
    use: () => {
      const read = useWishes(owner.id);
      const { mutateAsync } = useCreateWish();
      return { read, run: () => mutateAsync({ title: 'Kite' }) };
    },
  },
  'changing a wish, for my wishes': {
    read: [wishesApi, 'fetchWishes'],
    write: [wishesApi, 'updateWish'],
    use: () => {
      const read = useWishes(owner.id);
      // Looked up once, as the change renames it.
      const [sofa] = useState(() => seeded('Sofa'));
      const { mutateAsync } = useUpdateWish({ wishId: sofa });
      return {
        read,
        run: () => mutateAsync({ wishId: sofa, changes: { title: 'Armchair' } }),
      };
    },
  },
  'changing a wish, for the wish': {
    read: [wishesApi, 'fetchWish'],
    write: [wishesApi, 'updateWish'],
    use: () => {
      const [id] = useState(() => seeded('Sofa'));
      const read = useWish(id);
      // Looked up once, as the change renames it.
      const [sofa] = useState(() => seeded('Sofa'));
      const { mutateAsync } = useUpdateWish({ wishId: sofa });
      return {
        read,
        run: () => mutateAsync({ wishId: sofa, changes: { title: 'Armchair' } }),
      };
    },
  },
  'putting a wish in a category': {
    read: [listItemsApi, 'fetchListItems'],
    write: [listItemsApi, 'addListItem'],
    use: () => {
      const read = useListItems(owner.id);
      const { mutateAsync } = useAddListItem();
      return {
        read,
        run: () => mutateAsync({ list_id: christmas(), wish_id: seeded('Sofa') }),
      };
    },
  },
  'making an invite': {
    read: [invitesApi, 'fetchInvites'],
    write: [invitesApi, 'createInvite'],
    use: () => {
      const read = useInvites();
      const { mutateAsync } = useCreateInvite();
      return { read, run: () => mutateAsync() };
    },
  },
  'revoking an invite': {
    read: [invitesApi, 'fetchInvites'],
    write: [invitesApi, 'revokeInvite'],
    use: () => {
      const read = useInvites();
      const { mutateAsync } = useRevokeInvite();
      const open = () => mock.db.invites.find((i) => i.inviter_id === owner.id)!.id;
      return { read, run: () => mutateAsync(open()) };
    },
  },
  'accepting an invite': {
    who: stranger,
    read: [connectionsApi, 'fetchContacts'],
    write: [acceptInviteApi, 'acceptInvite'],
    use: () => {
      const read = useContacts();
      const { mutateAsync } = useAcceptInvite();
      return { read, run: () => mutateAsync(SEED_CODES.inviteFromOwner) };
    },
  },
  'removing a contact': {
    read: [connectionsApi, 'fetchContacts'],
    write: [connectionsApi, 'removeContact'],
    use: () => {
      const read = useContacts();
      const { mutateAsync } = useRemoveContact();
      return { read, run: () => mutateAsync(contact.id) };
    },
  },
  blocking: {
    read: [blocksApi, 'fetchBlocks'],
    write: [blocksApi, 'blockPerson'],
    use: () => {
      const read = useBlocks();
      const { mutateAsync } = useBlockPerson();
      return { read, run: () => mutateAsync(contact.id) };
    },
  },
  unblocking: {
    read: [blocksApi, 'fetchBlocks'],
    write: [blocksApi, 'unblockPerson'],
    setUp: () =>
      mock.db.blocks.push({ blocker_id: owner.id, blocked_id: contact.id, created_at: '' }),
    use: () => {
      const read = useBlocks();
      const { mutateAsync } = useUnblockPerson();
      return { read, run: () => mutateAsync(contact.id) };
    },
  },
  'opening a list link': {
    who: stranger,
    read: [wishesApi, 'fetchWishes'],
    write: [openListLinkApi, 'openListLink'],
    use: () => {
      const read = useWishes(owner.id);
      const { mutateAsync } = useOpenListLink();
      return { read, run: () => mutateAsync(SEED_CODES.birthdayLink) };
    },
  },
  'changing my name': {
    read: [profilesApi, 'fetchProfile'],
    write: [profilesApi, 'updateProfile'],
    use: () => {
      const read = useProfile(owner.id);
      const { mutateAsync } = useUpdateProfile();
      return { read, run: () => mutateAsync({ display_name: 'Ann' }) };
    },
  },
  reserving: {
    read: [reservationsApi, 'fetchReservations'],
    write: [reservationsApi, 'reserveWish'],
    use: () => {
      const read = useReservations(contact.id);
      const { mutateAsync } = useReserveWish();
      return { read, run: () => mutateAsync(target(seeded('Running shoes'))) };
    },
  },
  'undoing a reservation': {
    read: [reservationsApi, 'fetchMyReservations'],
    write: [reservationsApi, 'unreserveWish'],
    use: () => {
      const read = useMyReservations();
      const { mutateAsync } = useUnreserveWish();
      return { read, run: () => mutateAsync(target(seeded('Board game'))) };
    },
  },
};

// TanStack Query restarts a read on its way only when it has data, and would take the answer of
// a first one, made before the write, for news.
describe('a first read on its way when a change is made', () => {
  beforeEach(() => {
    resetMock();
    mock.delayMs = 0;
  });
  afterEach(() => jest.restoreAllMocks());

  const cases = Object.keys(CHANGES).flatMap((name) => [
    [name, 'is answered'],
    [name, 'loses its answer'],
  ]);

  it.each(cases)('is made again after %s, which %s', async (name, end) => {
    const change = CHANGES[name];
    change.setUp?.();
    const api = change.write[0] as Record<string, (...args: unknown[]) => Promise<unknown>>;
    const write = api[change.write[1]];
    if (end === 'loses its answer') {
      jest.spyOn(api, change.write[1]).mockImplementation(async (...args) => {
        await write(...args);
        throw new ApiError('network');
      });
    }
    const read = holdNextRead(...change.read);
    const screen = await screenAs(change.who ?? owner, change.use);
    await waitFor(() => expect(read.started()).toBe(true));
    read.answer();

    await act(() => screen.current.run().catch(() => {}));
    await act(() => read.arrive());

    // What the server holds now, asked directly.
    const real = (change.read[0] as typeof api)[change.read[1]];
    await waitFor(() => expect(read.calls()).toBeGreaterThan(1));
    const [args] = jest.mocked(real).mock.calls;
    const now = await real(...args);
    await waitFor(() => expect(screen.current.read.data).toEqual(now));
  });
});

describe('deleting a wish', () => {
  beforeEach(() => {
    resetMock();
    mock.delayMs = 0;
  });
  afterEach(() => jest.restoreAllMocks());

  const PATH = `${owner.id}/lamp.jpg`;

  async function withPhoto() {
    const lamp = mock.db.wishes.find((w) => w.id === seeded('Reading lamp'))!;
    lamp.image_path = PATH;
    mock.db.photos[PATH] = 'file:///lamp.jpg';
    const screen = await screenAs(owner, () => {
      const wishes = useWishes(owner.id);
      return {
        audiences: useMyAudiences(wishes.data ?? [], wishes),
        wishes,
        items: useListItems(owner.id),
        one: useWish(lamp.id),
        photo: usePhotoUrl(PATH),
        remove: useDeleteWish(),
      };
    });
    await waitFor(() => expect(screen.current.photo.data).toBe('file:///lamp.jpg'));
    await waitFor(() => expect(screen.current.items.data).not.toBeUndefined());
    return { screen, lamp: { ...lamp } };
  }

  it('reads the wish, its categories and its photo again', async () => {
    const { screen, lamp } = await withPhoto();

    await act(() => screen.current.remove.mutateAsync(lamp));

    await waitFor(() =>
      expect(screen.current.items.data?.filter((i) => i.wish_id === lamp.id)).toEqual([]),
    );
    await waitFor(() => expect(screen.current.photo.data).toBeNull());
    await waitFor(() => expect(screen.current.one.data).toBeNull());
  });

  it('shows no file it has removed, when the row stays', async () => {
    const { screen, lamp } = await withPhoto();
    jest.spyOn(wishesApi, 'deleteWish').mockRejectedValue(new ApiError('network'));

    await act(() => screen.current.remove.mutateAsync(lamp).catch(() => {}));

    await waitFor(() => expect(screen.current.photo.data).toBeNull());
  });

  it('says "Checking" about who sees the wishes while it is on its way', async () => {
    const { screen, lamp } = await withPhoto();
    jest.spyOn(photosApi, 'deletePhoto').mockReturnValue(new Promise(() => {}));
    const sofa = mock.db.wishes.find((w) => w.id === seeded('Sofa'))!;
    await waitFor(() => expect(screen.current.audiences.wishOf(sofa).kind).toBe('onlyMe'));

    await act(async () => void screen.current.remove.mutate(lamp));

    await waitFor(() => expect(screen.current.audiences.wishOf(sofa).kind).toBe('checking'));
  });
});

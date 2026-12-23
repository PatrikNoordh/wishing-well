// Every write that changes who sees something, or a list's link, against every read that shows
// the result: a read that left before the write and is answered after it never stays as the
// truth, whether it was the first read, one made again, or one whose screen left and came back.
import { QueryClient, QueryClientProvider, type UseQueryResult } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { PropsWithChildren } from 'react';

import { AuthProvider } from '@/contexts/AuthContext';
import { NoticeProvider } from '@/contexts/NoticeContext';
import { PhotoUploadsProvider } from '@/contexts/PhotoUploadsContext';
import { useBlockPerson, useBlocks, useUnblockPerson } from '@/hooks/useBlocks';
import { useContacts, useRemoveContact } from '@/hooks/useContacts';
import { useAcceptInvite } from '@/hooks/useInvites';
import { useAddListItem, useFileWishes, useListItems } from '@/hooks/useListItems';
import { useListLink, useListOpeners, useRegenerateListLink } from '@/hooks/useListLink';
import {
  useCreateList,
  useDeleteList,
  useLists,
  useMyListLinkAccess,
  useMyListShares,
  useRenameList,
} from '@/hooks/useLists';
import { useOpenListLink } from '@/hooks/useOpenListLink';
import { useProfile } from '@/hooks/useProfile';
import { useShareList } from '@/hooks/useShareList';
import { useShareWish } from '@/hooks/useShareWish';
import { useMyWishAudiences } from '@/hooks/useWishAudience';
import { useCreateWish, useDeleteWish, useUpdateWish, useWish, useWishes } from '@/hooks/useWishes';
import * as blocks from '@/lib/api/blocks';
import * as connections from '@/lib/api/connections';
import * as listItems from '@/lib/api/listItems';
import * as linkAccess from '@/lib/api/listLinkAccess';
import * as links from '@/lib/api/listLinks';
import * as openers from '@/lib/api/listOpeners';
import * as lists from '@/lib/api/lists';
import * as listShares from '@/lib/api/listShares';
import { PEOPLE, SEED_CODES } from '@/lib/api/mock/seed';
import { mock } from '@/lib/api/mock/server';
import * as profiles from '@/lib/api/profiles';
import * as wishAudience from '@/lib/api/wishAudience';
import * as wishes from '@/lib/api/wishes';
import type { ShareChoice } from '@/lib/sharing';
import { ownChoice } from '@/lib/sharing';
import { outcomeOf } from '@/lib/wishChoice';

import { freshApp, listId, seededId } from '../helpers/setupScreens';
import { holdNextRead } from '../helpers/slowReads';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));

const { owner, contact, stranger } = PEOPLE;

// The list shared by link, which the stranger has opened, and a wish in it.
let link = '';
let wish = '';
// The signed-in person, and someone whose things they may see.
let me = '';
let them = '';

const list = (id = link) => mock.db.lists.find((l) => l.id === id)!;

type Read = {
  module: object;
  name: string;
  use: () => UseQueryResult<unknown>;
  ask: () => () => Promise<unknown>;
};

function read(
  module: object,
  name: string,
  args: () => string[],
  use: () => UseQueryResult<unknown>,
): Read {
  const api = module as Record<string, (...a: string[]) => Promise<unknown>>;
  return {
    module,
    name,
    use,
    // Taken before the function is held.
    ask: () => {
      const real = api[name];
      return () => real(...args());
    },
  };
}

const READS = {
  'my lists': read(
    lists,
    'fetchLists',
    () => [me],
    () => useLists(me),
  ),
  'the chosen of my lists': read(listShares, 'fetchMyListShares', () => [], useMyListShares),
  'the openers of my lists': read(
    linkAccess,
    'fetchMyListLinkAccess',
    () => [],
    useMyListLinkAccess,
  ),
  'the link': read(
    links,
    'fetchListLink',
    () => [link],
    () => useListLink(link),
  ),
  'the names under "Opened by"': read(
    openers,
    'fetchListOpeners',
    () => [link],
    () => useListOpeners(link),
  ),
  'my categories': read(
    listItems,
    'fetchListItems',
    () => [me],
    () => useListItems(me),
  ),
  'my wishes': read(
    wishes,
    'fetchWishes',
    () => [me],
    () => useWishes(me),
  ),
  'the wish': read(
    wishes,
    'fetchWish',
    () => [wish],
    () => useWish(wish),
  ),
  'the chosen of my wishes': read(
    wishAudience,
    'fetchMyWishAudiences',
    () => [],
    useMyWishAudiences,
  ),
  'my contacts': read(connections, 'fetchContacts', () => [], useContacts),
  'my blocks': read(blocks, 'fetchBlocks', () => [], useBlocks),
  'their profile': read(
    profiles,
    'fetchProfile',
    () => [them],
    () => useProfile(them),
  ),
  'their lists': read(
    lists,
    'fetchLists',
    () => [them],
    () => useLists(them),
  ),
  'their categories': read(
    listItems,
    'fetchListItems',
    () => [them],
    () => useListItems(them),
  ),
  'their wishes': read(
    wishes,
    'fetchWishes',
    () => [them],
    () => useWishes(them),
  ),
};
type ReadName = keyof typeof READS;
const NAMES = Object.keys(READS) as ReadName[];

type Write = {
  // Who makes it, and whose things they look at: the owner and a contact unless said.
  as?: string;
  of?: string;
  before?: () => void | Promise<void>;
  use: () => () => Promise<unknown>;
  // The reads whose answer the write changes. Checked, so that no row is empty by mistake.
  changes: ReadName[];
  // Rows of a list or wish that is gone, which nothing looks up any more: not read again.
  gone?: ReadName[];
};

/** "Done" on the sheet of the list, as it is read when this is called. */
function useListChoice(choice: ShareChoice, people: string[] = []) {
  const { mutateAsync } = useShareList();
  return async () => {
    const rows = (await listShares.fetchListShares(link)).map((row) => row.person_id);
    return mutateAsync({
      listId: link,
      choice,
      ticks: new Map(people.map((id) => [id, true])),
      people,
      seen: ownChoice(list().share, rows),
      mayEndLink: true,
    });
  };
}

/** "Done" on the sheet of the wish. */
function useWishChoice(choice: 'only_me' | 'people', people: string[] = []) {
  const { mutateAsync } = useShareWish(wish);
  return async () => {
    const found = (await wishes.fetchWish(wish))!;
    const facts = {
      lists: await lists.fetchLists(me),
      items: await listItems.fetchListItems(me),
      shares: await listShares.fetchMyListShares(),
      audiences: await wishAudience.fetchWishAudience(wish),
      openers: await linkAccess.fetchMyListLinkAccess(),
      contacts: (await connections.fetchContacts()).map(({ person }) => ({
        id: person.id,
        name: person.display_name,
      })),
    };
    const ticks = new Map(people.map((id) => [id, true]));
    return mutateAsync({
      wishId: wish,
      choice,
      ticks,
      shown: outcomeOf(found, choice, ticks, facts),
      seen: ownChoice(
        found.audience,
        facts.audiences.map((row) => row.person_id),
      ),
    });
  };
}

const WRITES: Record<string, Write> = {
  'a list: link to "Only me"': {
    use: () => useListChoice('onlyMe'),
    changes: ['my lists', 'the openers of my lists', 'the link', 'the names under "Opened by"'],
  },
  'a list: link to "All my contacts"': {
    use: () => useListChoice('contacts'),
    changes: ['my lists', 'the openers of my lists', 'the link', 'the names under "Opened by"'],
  },
  'a list: "Only me" to link': {
    before: () => {
      list().share = 'private';
      mock.db.list_links.length = 0;
      mock.db.list_link_access.length = 0;
    },
    use: () => useListChoice('link'),
    changes: ['my lists', 'the link'],
  },
  'a list: "Only me" to chosen people': {
    before: () => {
      list().share = 'private';
      mock.db.list_links.length = 0;
      mock.db.list_link_access.length = 0;
    },
    use: () => useListChoice('people', [contact.id]),
    changes: ['my lists', 'the chosen of my lists'],
  },
  '"New link"': {
    use: () => {
      const { mutateAsync } = useRegenerateListLink();
      return () => mutateAsync({ listId: link, seen: SEED_CODES.birthdayLink });
    },
    changes: ['the openers of my lists', 'the link', 'the names under "Opened by"'],
  },
  'a wish: "Only me"': { use: () => useWishChoice('only_me'), changes: ['my wishes', 'the wish'] },
  'a wish: chosen people': {
    use: () => useWishChoice('people', [contact.id]),
    changes: ['my wishes', 'the wish', 'the chosen of my wishes'],
  },
  'a wish is edited': {
    use: () => {
      const { mutateAsync } = useUpdateWish({ wishId: wish });
      return () => mutateAsync({ wishId: wish, changes: { title: 'Mill' } });
    },
    changes: ['my wishes', 'the wish'],
  },
  'a wish is added': {
    use: () => {
      const { mutateAsync } = useCreateWish();
      return () => mutateAsync({ title: 'Kite' });
    },
    changes: ['my wishes'],
  },
  'a wish is deleted': {
    before: () => {
      mock.db.wish_audience.push({ wish_id: wish, person_id: contact.id });
    },
    use: () => {
      const { mutateAsync } = useDeleteWish();
      return () => mutateAsync({ id: wish, image_path: null });
    },
    changes: ['my categories', 'my wishes', 'the wish', 'the chosen of my wishes'],
    gone: ['the chosen of my wishes'],
  },
  'a wish is put in a category': {
    use: () => {
      const { mutateAsync } = useAddListItem();
      return () => mutateAsync({ list_id: listId('Christmas'), wish_id: wish });
    },
    changes: ['my categories'],
  },
  '"Categories" on a wish': {
    use: () => {
      const { mutateAsync } = useFileWishes();
      return () => mutateAsync({ add: [], remove: [{ list_id: link, wish_id: wish }] });
    },
    changes: ['my categories'],
  },
  'a category is made': {
    use: () => {
      const { mutateAsync } = useCreateList();
      return () => mutateAsync('Garage');
    },
    changes: ['my lists'],
  },
  'a category is renamed': {
    use: () => {
      const { mutateAsync } = useRenameList();
      return () => mutateAsync({ listId: link, title: 'Party' });
    },
    changes: ['my lists'],
  },
  'a list shared by link is deleted': {
    before: () => {
      mock.db.list_shares.push({ list_id: link, person_id: contact.id });
    },
    use: () => {
      const { mutateAsync } = useDeleteList();
      return () => mutateAsync(link);
    },
    changes: [
      'my lists',
      'the chosen of my lists',
      'the openers of my lists',
      'the link',
      'the names under "Opened by"',
      'my categories',
    ],
    gone: [
      'the chosen of my lists',
      'the openers of my lists',
      'the link',
      'the names under "Opened by"',
    ],
  },
  'a contact is removed': {
    use: () => {
      const { mutateAsync } = useRemoveContact();
      return () => mutateAsync(contact.id);
    },
    changes: [
      'the chosen of my wishes',
      'my contacts',
      'their profile',
      'their lists',
      'their wishes',
    ],
  },
  'a person is blocked': {
    of: stranger.id,
    use: () => {
      const { mutateAsync } = useBlockPerson();
      return () => mutateAsync(stranger.id);
    },
    changes: ['the openers of my lists', 'the names under "Opened by"', 'my blocks'],
  },
  'a contact is blocked': {
    use: () => {
      const { mutateAsync } = useBlockPerson();
      return () => mutateAsync(contact.id);
    },
    changes: [
      'the chosen of my wishes',
      'my contacts',
      'my blocks',
      'their profile',
      'their lists',
      'their wishes',
    ],
  },
  'a person is unblocked': {
    before: () => blocks.blockPerson(contact.id),
    use: () => {
      const { mutateAsync } = useUnblockPerson();
      return () => mutateAsync(contact.id);
    },
    changes: ['my blocks'],
  },
  'an invite is accepted': {
    of: stranger.id,
    use: () => {
      const { mutateAsync } = useAcceptInvite();
      return () => mutateAsync(SEED_CODES.inviteFromStranger);
    },
    changes: ['my contacts', 'their profile'],
  },
  "another person's link is opened": {
    as: stranger.id,
    of: owner.id,
    before: () => {
      mock.db.list_link_access.length = 0;
    },
    use: () => {
      const { mutateAsync } = useOpenListLink();
      return () => mutateAsync(SEED_CODES.birthdayLink);
    },
    changes: ['the wish', 'their profile', 'their lists', 'their categories', 'their wishes'],
  },
};

async function start(write: Write) {
  freshApp();
  link = listId('Birthday');
  wish = seededId('Coffee grinder');
  me = owner.id;
  them = write.of ?? contact.id;
  mock.db.list_link_access.push({ list_id: link, user_id: stranger.id, created_at: '' });
  await write.before?.();
  me = write.as ?? owner.id;
  mock.userId = me;
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { gcTime: Infinity },
    },
  });
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={client}>
      <AuthProvider>
        <NoticeProvider>
          <PhotoUploadsProvider>{children}</PhotoUploadsProvider>
        </NoticeProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
  return { wrapper };
}

afterEach(() => jest.restoreAllMocks());

describe.each(Object.keys(WRITES))('%s', (name) => {
  const write = WRITES[name];

  it('changes the answer of these reads', async () => {
    const { wrapper } = await start(write);
    const asks = NAMES.map((n) => READS[n].ask());
    const all = async () => Promise.all(asks.map(async (ask) => JSON.stringify(await ask())));
    const before = await all();
    const writer = await renderHook(write.use, { wrapper });

    await act(async () => void (await writer.result.current()));

    const after = await all();
    expect(NAMES.filter((_, i) => before[i] !== after[i])).toEqual(write.changes);
  });

  const HOW = ['the first read', 'a read made again', 'a read whose screen left and came back'];

  it.each(NAMES.flatMap((n) => HOW.map((how) => [n, how])))(
    'is not undone on screen by %s, %s',
    async (readName, how) => {
      const { wrapper } = await start(write);
      if (write.gone?.includes(readName as ReadName)) return;
      const { module, name: fn, use, ask } = READS[readName as ReadName];
      const truth = ask();
      const held = holdNextRead(module, fn);
      const writer = await renderHook(write.use, { wrapper });
      // Read while drawing, or a change of it draws nothing.
      const show = () =>
        renderHook(
          () => {
            const { data, isSuccess, refetch } = use();
            return { data, isSuccess, refetch };
          },
          { wrapper },
        );
      let screen = await show();
      const { result } = screen;
      await waitFor(() => expect(held.started()).toBe(true));
      if (how === 'a read made again') {
        await act(async () => held.arrive());
        await waitFor(() => expect(result.current.isSuccess).toBe(true));
        held.holdAgain();
        await act(async () => void result.current.refetch());
        await waitFor(() => expect(held.started()).toBe(true));
      }
      // Answered before the write, arriving after it.
      await act(async () => held.answer());
      const leaves = how === 'a read whose screen left and came back';
      if (leaves) await screen.unmount();

      await act(async () => void (await writer.result.current()));
      // Back before the old answer: it would join a read that is still on its way.
      if (leaves) screen = await show();
      await act(async () => held.arrive());

      const now = await truth();
      const seen = leaves ? screen.result : result;
      await waitFor(() => expect(seen.current.data).toEqual(now));
    },
  );
});

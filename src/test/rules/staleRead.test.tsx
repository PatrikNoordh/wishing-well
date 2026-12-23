// An answer to a read that left before a write never counts as news after it, in whatever order
// the two finish. Grid card, list header, wish screen and form all say who sees something.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { fireEvent, screen } from 'expo-router/testing-library';
import type { PropsWithChildren } from 'react';

import { AuthProvider } from '@/contexts/AuthContext';
import { useAddListItem } from '@/hooks/useListItems';
import { useMyAudiences } from '@/hooks/useMyAudiences';
import { useUpdateWish, useWish, useWishes } from '@/hooks/useWishes';
import { ApiError } from '@/lib/api/errors';
import * as listItems from '@/lib/api/listItems';
import { PEOPLE } from '@/lib/api/mock/seed';
import { mock } from '@/lib/api/mock/server';
import * as wishes from '@/lib/api/wishes';
import { i18n } from '@/lib/i18n';
import { queryKeys } from '@/lib/queryKeys';

import { freshApp, listId, openApp, press, pressSave, seededId } from '../helpers/setupScreens';
import { holdNextRead } from '../helpers/slowReads';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(async () => ({ granted: true })),
  launchCameraAsync: jest.fn(async () => ({
    canceled: false,
    assets: [{ uri: 'file:///camera.jpg' }],
  })),
  getPendingResultAsync: jest.fn(async () => null),
}));
jest.mock('@/lib/preparePhoto', () => ({ preparePhoto: async () => 'file:///small.jpg' }));

const owner = PEOPLE.owner.id;
const newWish = () => mock.db.wishes.at(-1)!;
const form = () => screen.findByText('Saved. What is it?');

describe('a read that left before a write, on screen', () => {
  beforeAll(() => i18n.changeLanguage('en'));
  beforeEach(() => {
    freshApp();
    jest.mocked(ImagePicker.launchCameraAsync).mockClear();
  });
  afterEach(() => jest.restoreAllMocks());

  it('does not let the form call a shared category private', async () => {
    const items = holdNextRead(listItems, 'fetchListItems');
    await openApp();
    await screen.findByRole('button', { name: /^Christmas/ });
    await press('button', /^Christmas/);
    items.answer();
    await press('button', 'Add a wish');
    await form();

    await act(() => items.arrive());

    expect(
      await screen.findByText('When you save, all your contacts will see it.'),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/stays private/)).toBeNull();

    await fireEvent.changeText(screen.getByLabelText('Title'), 'Kite');
    await pressSave();

    expect(await screen.findByRole('button', { name: /^Kite, .*Everyone$/ })).toBeOnTheScreen();
    await act(() => router.navigate(`/wish/${newWish().id}`));
    expect(await screen.findByLabelText('Who can see this: Everyone')).toBeOnTheScreen();
  });

  it('says it is not known, and offers "Try again", when the new read fails', async () => {
    const items = holdNextRead(listItems, 'fetchListItems');
    await openApp();
    await screen.findByRole('button', { name: /^Christmas/ });
    await press('button', /^Christmas/);
    items.answer();
    items.fail(new ApiError('network'));
    await press('button', 'Add a wish');
    await form();
    await act(() => items.arrive());

    expect(
      await screen.findByText('Who will see it when you save is not known right now.'),
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();

    items.fail();
    await press('button', 'Try again');

    expect(
      await screen.findByText('When you save, all your contacts will see it.'),
    ).toBeOnTheScreen();
  });

  it('does not let the grid call a saved, shared wish "Only me"', async () => {
    mock.db.lists.find((l) => l.owner_id === owner && l.is_main)!.share = 'contacts';
    const read = holdNextRead(wishes, 'fetchWishes');
    await openApp();
    await press('button', 'Add a wish');
    await form();
    // The server answers with the wish still "Only me", and the answer is slow to come.
    read.answer();

    await fireEvent.changeText(screen.getByLabelText('Title'), 'Kite');
    await pressSave();
    await act(() => read.arrive());

    expect(await screen.findByRole('button', { name: /^Kite, .*Everyone$/ })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /^New wish/ })).toBeNull();
  });
});

// Every order of a slow read and a write, for the sources the screens read from: the grid and
// the header read the wishes, the wish screen and the form read the one wish.
const WRITES = {
  'the form is saved': {
    wish: 'Journal',
    send: () => jest.spyOn(wishes, 'updateWish'),
    reads: ['fetchWishes', 'fetchWish'],
  },
  'a wish is put in a category': {
    wish: 'Sofa',
    send: () => jest.spyOn(listItems, 'addListItem'),
    reads: ['fetchWishes', 'fetchWish', 'fetchListItems'],
  },
} as const;
type Write = keyof typeof WRITES;

const ORDERS = ['before', 'during', 'after'] as const;
const ENDS = ['is answered', 'loses its answer', 'fails'] as const;
const READS = ['for the first time', 'again'] as const;

const CASES = (Object.keys(WRITES) as Write[]).flatMap((write) =>
  WRITES[write].reads.flatMap((read) =>
    READS.flatMap((how) =>
      ORDERS.flatMap((order) => ENDS.map((end) => [write, read, how, order, end] as const)),
    ),
  ),
);

describe('who sees a wish, after a write and a slow read', () => {
  beforeEach(freshApp);
  afterEach(() => jest.restoreAllMocks());

  it.each(CASES)(
    'is right: %s, %s read %s, leaving %s the write, which %s',
    async (write, read, how, order, end) => {
      const wishId = seededId(WRITES[write].wish);
      const christmas = listId('Christmas');
      const client = new QueryClient({
        defaultOptions: {
          queries: { retry: false, gcTime: Infinity },
          mutations: { gcTime: Infinity },
        },
      });
      const wrapper = ({ children }: PropsWithChildren) => (
        <QueryClientProvider client={client}>
          <AuthProvider>{children}</AuthProvider>
        </QueryClientProvider>
      );

      // The write reaches the server, and answers, when the test says so.
      const spy = WRITES[write].send() as jest.Mock;
      const real = spy.getMockImplementation()!;
      let finish = () => {};
      spy.mockImplementation(
        (...args: unknown[]) =>
          new Promise((resolve, reject) => {
            finish = () => {
              if (end === 'fails') return reject(new ApiError('network'));
              const done = real(...args) as Promise<unknown>;
              if (end === 'loses its answer') {
                done.then(() => reject(new ApiError('network')), reject);
              } else done.then(resolve, reject);
            };
          }),
      );

      const api = read === 'fetchListItems' ? listItems : wishes;
      const key = {
        fetchWishes: queryKeys.wishes(owner, owner),
        fetchWish: queryKeys.wish(owner, wishId),
        fetchListItems: queryKeys.listItems(owner, owner),
      }[read];
      const held = holdNextRead(api, read);

      const useReads = () => {
        const all = useWishes(owner);
        const one = useWish(wishId);
        const listed = all.data?.find((w) => w.id === wishId);
        const grid = useMyAudiences(listed ? [listed] : [], all);
        const single = useMyAudiences(one.data ? [one.data] : [], one);
        const header = grid.lists.data?.find((l) => l.id === christmas);
        return {
          card: listed && grid.wishOf(listed).kind,
          header: header && grid.listOf(header).kind,
          wishScreen: one.data ? single.wishOf(one.data).kind : undefined,
        };
      };
      const writer = await renderHook(
        () => ({ save: useUpdateWish({ wishId }), file: useAddListItem() }),
        {
          wrapper,
        },
      );
      let reader: { current: ReturnType<typeof useReads> } | undefined;
      const mount = async () => (reader = (await renderHook(useReads, { wrapper })).result);

      // The read leaves now, and the server answers it from what it holds now.
      const leave = async () => {
        if (how === 'again') {
          held.holdAgain();
          await act(() => void client.refetchQueries({ queryKey: key }));
        } else await mount();
        await waitFor(() => expect(held.started()).toBe(true));
        held.answer();
      };

      if (how === 'again') {
        await mount();
        await waitFor(() => expect(held.started()).toBe(true));
        await act(() => held.arrive());
        await waitFor(() => expect(reader!.current.wishScreen).toBe('onlyMe'));
      }

      if (order === 'before') await leave();
      let answered: Promise<unknown> = Promise.resolve();
      await act(async () => {
        const run =
          write === 'the form is saved'
            ? writer.result.current.save.mutateAsync({ wishId, changes: { audience: 'lists' } })
            : writer.result.current.file.mutateAsync({ list_id: christmas, wish_id: wishId });
        answered = run.catch(() => {});
      });
      if (order === 'during') await leave();
      await act(async () => {
        finish();
        await answered;
      });
      if (order === 'after') await leave();
      await act(() => held.arrive());
      if (!reader) await mount();

      const truth = end === 'fails' ? 'onlyMe' : 'contacts';
      await waitFor(() =>
        expect(reader!.current).toEqual({ card: truth, header: 'contacts', wishScreen: truth }),
      );
    },
  );
});

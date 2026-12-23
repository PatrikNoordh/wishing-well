// What the two files about two phones share: a choice as one word, and for the sheet of a wish
// and of a list how the other phone saves, what is saved now and what can be tapped here.
import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, screen } from 'expo-router/testing-library';

import * as listShares from '@/lib/api/listShares';
import * as lists from '@/lib/api/lists';
import { PEOPLE } from '@/lib/api/mock/seed';
import { mock } from '@/lib/api/mock/server';
import type { ListShareMode, WishAudienceMode } from '@/lib/api/types';
import * as wishAudience from '@/lib/api/wishAudience';
import * as wishes from '@/lib/api/wishes';

import { listId, seededId } from './setupScreens';

export const { contact: bo, otherContact: cleo } = PEOPLE;
const PERSON = { Bo: bo.id, Cleo: cleo.id };
type Name = keyof typeof PERSON;

// A choice as one word: "only_me", "lists", "people:Bo,Cleo".
export const nameOf = (id: string) => (id === bo.id ? 'Bo' : 'Cleo');
export const people = (names: Name[]) => `people:${[...names].sort().join(',')}`;
export const namesIn = (choice: string) =>
  choice.startsWith('people:') ? (choice.slice(7).split(',') as Name[]) : [];

export const settle = () => act(() => jest.advanceTimersByTimeAsync(1000));
export const reconnect = async () => {
  await act(async () => {
    onlineManager.setOnline(false);
    onlineManager.setOnline(true);
  });
  await settle();
};
export const radio = (name: RegExp) => screen.getByRole('radio', { name });
export const choose = (name: RegExp) => fireEvent.press(radio(name));
export const tickCleo = () => fireEvent.press(screen.getByRole('checkbox', { name: 'Cleo' }));
export const ticked = () => screen.queryByRole('checkbox', { name: 'Cleo' });
// "Could not be saved" is the answer when a person added here was added there meanwhile.
export const refusal = () =>
  screen.queryByText(/has changed since you looked|now shared by link|could not be saved/);

export const wishSheet = (() => {
  const id = () => seededId('Cookbook');
  const now = () => {
    const { audience } = mock.db.wishes.find((w) => w.id === id())!;
    if (audience !== 'people') return audience;
    const rows = mock.db.wish_audience.filter((row) => row.wish_id === id());
    return people(rows.map((row) => nameOf(row.person_id)));
  };

  /** What "Done" on the other phone does: the chosen people, then the choice, every time. */
  const save = async (choice: string) => {
    if (choice.startsWith('people:')) {
      for (const [name, person_id] of Object.entries(PERSON)) {
        const row = { wish_id: id(), person_id };
        const has = mock.db.wish_audience.some(
          (r) => r.wish_id === row.wish_id && r.person_id === person_id,
        );
        const wanted = namesIn(choice).includes(name as Name);
        if (wanted && !has) await wishAudience.addWishAudience(row);
        if (!wanted && has) await wishAudience.removeWishAudience(row);
      }
    }
    const audience = choice.startsWith('people:') ? 'people' : (choice as WishAudienceMode);
    await wishes.updateWish(id(), { audience });
  };

  const SHOWN = ['lists', 'people:Bo', 'only_me'];
  const THERE = ['only_me', 'lists', 'people:Bo', 'people:Cleo'];
  // What is tapped here, and what "Done" then asks for. Null: "Done" is held.
  const TAPS: {
    tap: string;
    press: () => unknown;
    asks: (shown: string) => string | null;
  }[] = [
    { tap: 'nothing', press: () => {}, asks: (shown) => shown },
    { tap: '"Only me"', press: () => choose(/^Only me,/), asks: () => 'only_me' },
    { tap: '"Same as the lists"', press: () => choose(/^Same as the lists,/), asks: () => 'lists' },
    {
      tap: '"Only chosen people"',
      press: () => choose(/^Only chosen people,/),
      // Starts with who sees it: all contacts through "Christmas", Bo, or nobody.
      asks: (shown) =>
        shown === 'lists' ? 'people:Bo,Cleo' : shown === 'people:Bo' ? shown : null,
    },
    {
      tap: 'Cleo’s box',
      press: async () => {
        if (!ticked()) await choose(/^Only chosen people,/);
        await tickCleo();
      },
      asks: (shown) =>
        shown === 'lists' ? 'people:Bo' : shown === 'people:Bo' ? 'people:Bo,Cleo' : 'people:Cleo',
    },
  ];

  return { id, now, save, SHOWN, THERE, TAPS };
})();

export const listSheet = (() => {
  const id = () => listId('Christmas');
  const now = () => {
    const { share } = mock.db.lists.find((l) => l.id === id())!;
    if (share !== 'people') return share;
    const rows = mock.db.list_shares.filter((row) => row.list_id === id());
    return people(rows.map((row) => nameOf(row.person_id)));
  };

  const save = async (choice: string) => {
    if (choice.startsWith('people:')) {
      for (const [name, person_id] of Object.entries(PERSON)) {
        const row = { list_id: id(), person_id };
        const has = mock.db.list_shares.some(
          (r) => r.list_id === row.list_id && r.person_id === person_id,
        );
        const wanted = namesIn(choice).includes(name as Name);
        if (wanted && !has) await listShares.addListShare(row);
        if (!wanted && has) await listShares.removeListShare(row);
      }
    }
    const share = choice.startsWith('people:') ? 'people' : (choice as ListShareMode);
    await lists.updateListShare(id(), share);
  };

  const SHOWN = ['private', 'contacts', 'people:Bo', 'link'];
  const THERE = ['private', 'contacts', 'people:Bo', 'people:Cleo', 'link'];
  const TAPS: {
    tap: string;
    press: () => unknown;
    asks: (shown: string) => string | null;
  }[] = [
    { tap: 'nothing', press: () => {}, asks: (shown) => shown },
    { tap: '"Only me"', press: () => choose(/^Only me,/), asks: () => 'private' },
    { tap: '"All my contacts"', press: () => choose(/^All my contacts,/), asks: () => 'contacts' },
    {
      tap: '"Anyone with the link"',
      press: () => choose(/^Anyone with the link,/),
      asks: () => 'link',
    },
    {
      tap: '"Chosen people"',
      press: () => choose(/^Chosen people,/),
      asks: (shown) => (shown === 'people:Bo' ? shown : null),
    },
    {
      tap: 'Cleo’s box',
      press: async () => {
        if (!ticked()) await choose(/^Chosen people,/);
        await tickCleo();
      },
      asks: (shown) => (shown === 'people:Bo' ? 'people:Bo,Cleo' : 'people:Cleo'),
    },
  ];

  return { id, now, save, SHOWN, THERE, TAPS };
})();

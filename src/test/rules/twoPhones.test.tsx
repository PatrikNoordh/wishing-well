// Two phones, one owner: what a sheet or the form of a new wish shows, what the other phone
// saves before, during and after a save here, and what is tapped here. A choice saved there
// before this phone's last write is never written over, and the sheet says so.
//
// Not covered, as it takes a database function: a save is several writes, and only the last
// one is conditional. Chosen people written here before a refusal stay written.
import { act } from '@testing-library/react-native';
import { onlineManager } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { fireEvent, screen, waitFor } from 'expo-router/testing-library';

import { markChosen } from '@/lib/chosenWishes';
import { ApiError } from '@/lib/api/errors';
import * as linkAccess from '@/lib/api/listLinkAccess';
import * as listShares from '@/lib/api/listShares';
import * as lists from '@/lib/api/lists';
import { PEOPLE } from '@/lib/api/mock/seed';
import { mock } from '@/lib/api/mock/server';
import * as photos from '@/lib/api/photos';
import * as wishAudience from '@/lib/api/wishAudience';
import * as wishes from '@/lib/api/wishes';
import type { ListShareMode, WishAudienceMode } from '@/lib/api/types';
import { i18n } from '@/lib/i18n';

import { button } from '../helpers/screenQueries';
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

const { contact: bo, otherContact: cleo } = PEOPLE;
const PERSON = { Bo: bo.id, Cleo: cleo.id };
type Name = keyof typeof PERSON;

beforeAll(() => i18n.changeLanguage('en'));
beforeEach(freshApp);
afterEach(() => {
  jest.restoreAllMocks();
  onlineManager.setOnline(true);
});

// A choice as one word: "only_me", "lists", "people:Bo,Cleo".
const nameOf = (id: string) => (id === bo.id ? 'Bo' : 'Cleo');
const people = (names: Name[]) => `people:${[...names].sort().join(',')}`;
const namesIn = (choice: string) =>
  choice.startsWith('people:') ? (choice.slice(7).split(',') as Name[]) : [];

const settle = () => act(() => jest.advanceTimersByTimeAsync(1000));
const reconnect = async () => {
  await act(async () => {
    onlineManager.setOnline(false);
    onlineManager.setOnline(true);
  });
  await settle();
};
const radio = (name: RegExp) => screen.getByRole('radio', { name });
const choose = (name: RegExp) => fireEvent.press(radio(name));
const tickCleo = () => fireEvent.press(screen.getByRole('checkbox', { name: 'Cleo' }));
const ticked = () => screen.queryByRole('checkbox', { name: 'Cleo' });
// "Could not be saved" is the answer when a person added here was added there meanwhile.
const refusal = () =>
  screen.queryByText(/has changed since you looked|now shared by link|could not be saved/);

// When the other phone saves, seen from "Done" here.
const TIMINGS = [
  'before "Done", unseen',
  'before "Done", and read by the sheet after the tap',
  'between the read and the writes',
  'just before the last write',
  'after the last write',
  'after a "Done" here that failed at its last write',
] as const;
type Timing = (typeof TIMINGS)[number];

/** The moments there are: there is none in a read, or a write, that is not made. */
const moments = (saves: boolean, writes: boolean) =>
  writes ? TIMINGS : TIMINGS.slice(0, saves ? 3 : 2);

/** Untapped, "Done" saves only "Only me". And only what is changed is written, but for it. */
const wishDone = (tap: string, shown: string, asked: string) => {
  const saves = tap !== 'nothing' || shown === 'only_me';
  return { saves, writes: saves && (asked !== shown || asked === 'only_me') };
};

/** For a list, untapped "Done" saves nothing. */
const listDone = (tap: string, shown: string, asked: string) => {
  const saves = tap !== 'nothing';
  return { saves, writes: saves && asked !== shown };
};

const midSave = (timing: Timing) => timing === TIMINGS[2] || timing === TIMINGS[3];

/** What is there is what the sheet showed, or what "Done" asks for, and nothing is lost. */
const unhurt = (timing: Timing, there: string, shown: string, asked: string, writes: boolean) =>
  midSave(timing) ? !writes && there === shown : there === shown || there === asked;

/**
 * By the press the sheet has read what was saved there, in all it was not tapped about. A tap on
 * "Chosen people" holds no names: after a new read the boxes are those saved there.
 */
const showsThere = (timing: Timing, tap: string, there: string) =>
  timing === TIMINGS[1] ||
  (timing === TIMINGS[5] &&
    (tap === 'nothing' || (there.startsWith('people:') && /chosen|Chosen|box/.test(tap))));

/** Runs "Done" with the other phone's save at `timing`. `held` are the calls it is timed by. */
async function doneWith(
  timing: Timing,
  elsewhere: () => Promise<void>,
  held: { read: [object, string]; last: [object, string] },
) {
  if (timing === 'before "Done", unseen' || timing === TIMINGS[1]) {
    await act(elsewhere);
    if (timing === TIMINGS[1]) await reconnect();
    if (button('Done').props.accessibilityState?.disabled) return false;
    await press('button', 'Done');
    await settle();
    return true;
  }
  if (timing === TIMINGS[5]) {
    const [module, name] = held.last;
    jest
      .spyOn(module as Record<string, () => Promise<unknown>>, name)
      .mockRejectedValueOnce(new ApiError('network'));
    await press('button', 'Done');
    await settle();
    await act(elsewhere);
    await reconnect();
    if (button('Done').props.accessibilityState?.disabled) return false;
    await press('button', 'Done');
    await settle();
    return true;
  }
  const [module, name] = timing === 'between the read and the writes' ? held.read : held.last;
  const call = holdNextRead(module, name);
  await press('button', 'Done');
  await settle();
  // The call it is timed by is made: held on, the other phone's save would be held in its place.
  expect(call.started()).toBe(true);
  if (timing === 'after the last write') await act(async () => call.answer());
  await act(elsewhere);
  await act(async () => call.arrive());
  await settle();
  return true;
}

// Hundreds of renders in one file: a pause to free memory can take most of the usual 5 s, and
// lands in whichever test is running.
jest.setTimeout(20_000);

describe('the sheet of a wish', () => {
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

  const cells = SHOWN.flatMap((shown) =>
    TAPS.flatMap((tap) => {
      const asked = tap.asks(shown);
      if (asked === null) return [];
      const { saves, writes } = wishDone(tap.tap, shown, asked);
      return THERE.flatMap((there) =>
        moments(saves, writes).map((timing) => ({ ...tap, shown, there, timing })),
      );
    }),
  );

  it.each(cells)(
    'shows $shown, $tap tapped, "$there" saved there $timing',
    async ({ shown, tap, press: tapIt, asks, there, timing }) => {
      const asked = asks(shown)!;
      const { saves, writes } = wishDone(tap, shown, asked);
      await act(() => save(shown));
      await openApp('/');
      await fireEvent.press(
        await screen.findByRole('button', { name: /^Who can see “Cookbook”: / }),
      );
      await settle();
      await tapIt();

      const done = await doneWith(timing, () => save(there), {
        read: [linkAccess, 'fetchMyListLinkAccess'],
        last: [wishes, 'updateWish'],
      });

      // Read again by the sheet and nothing tapped: it shows what was saved there, as it is.
      const behind = saves && !(timing === TIMINGS[1] && tap === 'nothing');
      if (timing === 'after the last write') {
        expect(now()).toBe(there);
        if (there !== asked) expect(refusal()).not.toBeNull();
      } else if (!behind) {
        expect(now()).toBe(there);
      } else if (showsThere(timing, tap, there) && there !== shown) {
        // What the sheet showed by the press: nothing else may come of it.
        expect(now()).toBe(there);
      } else if (unhurt(timing, there, shown, asked, writes)) {
        expect(now()).toBe(asked);
        expect(refusal()).toBeNull();
      } else {
        if (done) expect(refusal()).not.toBeNull();
        // Chosen people are written one by one before the refused choice, in a save that was
        // under way when the other was made.
        if (!midSave(timing) || !there.startsWith('people:')) {
          expect(now()).toBe(there);
        } else {
          expect(now()).toMatch(/^people:/);
          for (const name of namesIn(now())) {
            expect([...namesIn(there), ...namesIn(asked)]).toContain(name);
          }
        }
      }
    },
  );
});

describe('the sheet of a list', () => {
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

  const SHOWN = ['private', 'contacts', 'people:Bo'];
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

  const cells = SHOWN.flatMap((shown) =>
    TAPS.flatMap((tap) => {
      const asked = tap.asks(shown);
      if (asked === null) return [];
      const { saves, writes } = listDone(tap.tap, shown, asked);
      return THERE.flatMap((there) =>
        moments(saves, writes).map((timing) => ({ ...tap, shown, there, timing })),
      );
    }),
  );

  it.each(cells)(
    'shows $shown, $tap tapped, "$there" saved there $timing',
    async ({ shown, tap, press: tapIt, asks, there, timing }) => {
      const asked = asks(shown)!;
      const { saves, writes } = listDone(tap, shown, asked);
      await act(() => save(shown));
      await openApp(`/?category=${id()}`);
      await fireEvent.press(await screen.findByRole('button', { name: 'Share' }));
      await settle();
      await tapIt();

      const done = await doneWith(timing, () => save(there), {
        read: [listShares, 'fetchListShares'],
        last: [lists, 'updateListShare'],
      });

      if (timing === 'after the last write') {
        expect(now()).toBe(there);
        if (there !== asked) expect(refusal()).not.toBeNull();
      } else if (!saves) {
        expect(now()).toBe(there);
      } else if (showsThere(timing, tap, there) && there !== shown) {
        // What the sheet showed by the press: nothing else may come of it.
        expect(now()).toBe(there);
      } else if (unhurt(timing, there, shown, asked, writes)) {
        expect(now()).toBe(asked);
        expect(refusal()).toBeNull();
      } else {
        if (done) {
          // A link made there is asked about, or refused, and never ended unasked.
          if (!screen.queryByText('Stop sharing by link?')) expect(refusal()).not.toBeNull();
        }
        // Chosen people are written one by one before the refused choice, in a save that was
        // under way when the other was made.
        if (!midSave(timing) || !there.startsWith('people:')) {
          expect(now()).toBe(there);
        } else {
          expect(now()).toMatch(/^people:/);
          for (const name of namesIn(now())) {
            expect([...namesIn(there), ...namesIn(asked)]).toContain(name);
          }
        }
      }
    },
  );
});

describe('"Save" on a new wish', () => {
  const newWish = () => mock.db.wishes.at(-1)!;
  const save = async (choice: string) => {
    if (choice === 'a new name') {
      await wishes.updateWish(newWish().id, { title: 'Named there' });
      return;
    }
    if (choice.startsWith('people:')) {
      await wishAudience.addWishAudience({ wish_id: newWish().id, person_id: bo.id });
    }
    const audience = choice.startsWith('people:') ? 'people' : (choice as WishAudienceMode);
    await wishes.updateWish(newWish().id, { audience });
  };

  const THERE = ['only_me', 'lists', 'people:Bo', 'a new name'];
  const WHEN = [
    'while the photo was on its way',
    'before the form had read the wish',
    'before "Save"',
    'while "Save" was on its way',
    'after "Save"',
  ];

  it.each(THERE.flatMap((there) => WHEN.map((when) => ({ there, when }))))(
    '"$there" saved there $when',
    async ({ there, when }) => {
      if (when === WHEN[0]) {
        const upload = photos.uploadPhoto;
        jest.spyOn(photos, 'uploadPhoto').mockImplementationOnce(async (...args) => {
          await save(there);
          return upload(...args);
        });
      }
      const write = wishes.updateWish;
      if (when === WHEN[1]) {
        jest.spyOn(wishes, 'updateWish').mockImplementationOnce(async (...args) => {
          const written = { ...(await write(...args)) };
          await save(there);
          return written;
        });
      }
      await openApp('/add');
      await fireEvent.changeText(await screen.findByLabelText('Title'), 'Kite');
      await waitFor(() => expect(button('Save')).toBeEnabled());
      if (when === WHEN[2]) await act(() => save(there));
      if (when === WHEN[3]) {
        jest.spyOn(wishes, 'updateWish').mockImplementationOnce(async (...args) => {
          await save(there);
          return write(...args);
        });
      }

      await pressSave();
      await settle();
      if (when === WHEN[4]) await act(() => save(there));

      // Only "after" can a new name leave the wish shared: any earlier write keeps it private.
      const expected =
        there === 'a new name'
          ? when === WHEN[4]
            ? 'lists'
            : 'only_me'
          : there.startsWith('people:')
            ? 'people'
            : there;
      expect(newWish().audience).toBe(expected);
      // Refused: the form is still there, and the next "Save" writes the rest and no audience.
      if (screen.queryByRole('button', { name: 'Save' })) {
        await pressSave();
        await waitFor(() => expect(newWish().title).toBe('Kite'));
        expect(newWish().audience).toBe(expected);
      }
    },
  );

  it('leaves a choice made on its own sheet', async () => {
    await openApp('/add');
    await screen.findByLabelText('Title');
    markChosen(newWish().id);
    await fireEvent.changeText(screen.getByLabelText('Title'), 'Kite');

    await pressSave();

    await waitFor(() => expect(newWish().title).toBe('Kite'));
    expect(newWish().audience).toBe('only_me');
    expect(ImagePicker.launchCameraAsync).toHaveBeenCalled();
  });
});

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
import { mock } from '@/lib/api/mock/server';
import * as photos from '@/lib/api/photos';
import * as wishAudience from '@/lib/api/wishAudience';
import * as wishes from '@/lib/api/wishes';
import type { WishAudienceMode } from '@/lib/api/types';
import { i18n } from '@/lib/i18n';

import { button } from '../helpers/screenQueries';
import { freshApp, openApp, press, pressSave } from '../helpers/setupScreens';
import { holdNextRead } from '../helpers/slowReads';
import {
  namesIn,
  settle,
  reconnect,
  refusal,
  wishSheet,
  listSheet,
  bo,
} from '../helpers/twoPhones';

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

beforeAll(() => i18n.changeLanguage('en'));
beforeEach(freshApp);
afterEach(() => {
  jest.restoreAllMocks();
  onlineManager.setOnline(true);
});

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
  const { now, save, SHOWN, THERE, TAPS } = wishSheet;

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
  const { id, now, save, SHOWN, THERE, TAPS } = listSheet;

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

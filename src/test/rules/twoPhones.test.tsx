// Two phones, one owner: what a sheet or the form of a new wish shows, what the other phone
// saves before, during and after a save here, and what is tapped here. The sheet of a list is in
// twoPhonesList.test.tsx. A choice saved there
// before this phone's last write is never written over, and the sheet says so.
//
// Not covered, as it takes a database function: a save is several writes, and only the last
// one is conditional. Chosen people written here before a refusal stay written.
import { act } from '@testing-library/react-native';
import { onlineManager } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { fireEvent, screen, waitFor } from 'expo-router/testing-library';

import { markChosen } from '@/lib/chosenWishes';
import * as linkAccess from '@/lib/api/listLinkAccess';
import { mock } from '@/lib/api/mock/server';
import * as photos from '@/lib/api/photos';
import * as wishAudience from '@/lib/api/wishAudience';
import * as wishes from '@/lib/api/wishes';
import type { WishAudienceMode } from '@/lib/api/types';
import { i18n } from '@/lib/i18n';

import { button } from '../helpers/screenQueries';
import { freshApp, openApp, pressSave } from '../helpers/setupScreens';
import { namesIn, settle, refusal, wishSheet, bo } from '../helpers/twoPhones';
import { TIMINGS, doneWith, midSave, moments, showsThere, unhurt } from '../helpers/twoPhonesDone';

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

/** Untapped, "Done" saves only "Only me". And only what is changed is written, but for it. */
const wishDone = (tap: string, shown: string, asked: string) => {
  const saves = tap !== 'nothing' || shown === 'only_me';
  return { saves, writes: saves && (asked !== shown || asked === 'only_me') };
};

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

// Two phones, one owner, on the sheet of a list: what it shows, what the other phone saves
// before, during and after "Done" here, and what is tapped here. A choice saved there before
// this phone's last write is never written over, and a link is never ended unasked. "New link"
// and handing the link out are in twoPhonesLink.test.tsx.
import { act } from '@testing-library/react-native';
import { onlineManager } from '@tanstack/react-query';
import { fireEvent, screen } from 'expo-router/testing-library';

import * as listShares from '@/lib/api/listShares';
import * as lists from '@/lib/api/lists';
import { i18n } from '@/lib/i18n';

import { freshApp, openApp } from '../helpers/setupScreens';
import { namesIn, settle, refusal, listSheet } from '../helpers/twoPhones';
import { doneWith, midSave, moments, showsThere, unhurt } from '../helpers/twoPhonesDone';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({ getPendingResultAsync: jest.fn(async () => null) }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));

beforeAll(() => i18n.changeLanguage('en'));
beforeEach(freshApp);
afterEach(() => {
  jest.restoreAllMocks();
  onlineManager.setOnline(true);
});

/** Untapped, "Done" saves nothing. And only what is changed is written. */
const listDone = (tap: string, shown: string, asked: string) => {
  const saves = tap !== 'nothing';
  return { saves, writes: saves && asked !== shown };
};

// Hundreds of renders in one file, as in twoPhones.test.tsx.
jest.setTimeout(20_000);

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

      const done = await doneWith(
        timing,
        () => save(there),
        { read: [listShares, 'fetchListShares'], last: [lists, 'updateListShare'] },
        { endsLink: shown === 'link' },
      );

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

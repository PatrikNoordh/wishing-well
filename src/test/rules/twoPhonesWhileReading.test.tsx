// Taps made while a sheet is reading, as it is opened or again, and before such a read. The
// other timings are in twoPhones.test.tsx: together they need more memory than one file gets.
import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, screen } from 'expo-router/testing-library';

import * as linkAccess from '@/lib/api/listLinkAccess';
import * as wishes from '@/lib/api/wishes';
import { i18n } from '@/lib/i18n';

import { button } from '../helpers/screenQueries';
import { freshApp, openApp, press } from '../helpers/setupScreens';
import { holdNextRead } from '../helpers/slowReads';
import {
  settle,
  reconnect,
  choose,
  tickCleo,
  ticked,
  refusal,
  wishSheet,
  listSheet,
} from '../helpers/twoPhones';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({ getPendingResultAsync: jest.fn(async () => null) }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));

beforeAll(() => i18n.changeLanguage('en'));
beforeEach(freshApp);
afterEach(() => {
  jest.restoreAllMocks();
  onlineManager.setOnline(true);
});

// A tap "tapped while the sheet was reading", as it is opened or again, is not taken: a choice
// read after it would be hidden by it, and could not be told from one that was tapped over.
const READS = ['as it opens', 'on a new read'] as const;

type Sheet = {
  // The screen behind, which shows what was saved before the other phone's save.
  render: () => Promise<unknown>;
  open: () => Promise<unknown>;
  // The read that is held: one the sheet makes as it opens, and one it makes again later.
  held: Record<(typeof READS)[number], [object, string]>;
};

const locked = (role: 'radio' | 'checkbox') =>
  screen.queryAllByRole(role).map((row) => row.props.accessibilityState.disabled);

async function tapWhileReading(
  reading: (typeof READS)[number],
  { render, open, held }: Sheet,
  elsewhere: () => Promise<void>,
  tap: () => unknown,
) {
  await render();
  if (reading === 'on a new read') {
    await open();
    await settle();
  }
  await act(elsewhere);
  const call = holdNextRead(...held[reading]);
  if (reading === 'on a new read') await reconnect();
  else await open();
  await settle();
  expect(call.started()).toBe(true);
  expect(locked('radio')).not.toHaveLength(0);
  expect([...locked('radio'), ...locked('checkbox')]).not.toContain(false);
  await tap();
  await act(async () => call.arrive());
  await settle();
  expect(locked('radio')).not.toContain(true);
  await press('button', 'Done');
  await settle();
}

/** A tap made before a new read stays, and "Done" waits for the read. */
async function tapBeforeANewRead(
  { render, open, held }: Sheet,
  elsewhere: () => Promise<void>,
  tap: () => unknown,
  // Started on a link: leaving it is asked about, and answered.
  { endsLink = false } = {},
) {
  await render();
  await open();
  await settle();
  await tap();
  await act(elsewhere);
  const call = holdNextRead(...held['on a new read']);
  await reconnect();
  expect(call.started()).toBe(true);
  expect([...locked('radio'), ...locked('checkbox')]).not.toContain(false);
  expect(button('Done')).toBeDisabled();
  await act(async () => call.arrive());
  await settle();
  const enabled = !button('Done').props.accessibilityState?.disabled;
  if (enabled) await press('button', 'Done');
  if (endsLink && screen.queryByRole('button', { name: 'Stop the link' })) {
    await press('button', 'Stop the link');
  }
  await settle();
  return enabled;
}

/** One box or one option: the boxes are not drawn while the sheet of a wish reads. */
const tapWhileLocked = (tap: string, option: () => unknown) =>
  tap === 'Cleo’s box' && ticked() ? tickCleo() : option();

// Hundreds of renders in one file, as in twoPhones.test.tsx.
jest.setTimeout(20_000);

describe('the sheet of a wish', () => {
  const { now, save, SHOWN, THERE, TAPS } = wishSheet;

  const sheet: Sheet = {
    render: async () => {
      await openApp('/');
      await screen.findByRole('button', { name: /^Who can see “Cookbook”: / });
      await settle();
    },
    open: () => fireEvent.press(screen.getByRole('button', { name: /^Who can see “Cookbook”: / })),
    held: {
      'as it opens': [linkAccess, 'fetchMyListLinkAccess'],
      'on a new read': [wishes, 'fetchWish'],
    },
  };
  const changes = SHOWN.flatMap((shown) =>
    TAPS.filter(({ tap }) => tap !== 'nothing').flatMap((tap) =>
      tap.asks(shown) === null ? [] : THERE.map((there) => ({ ...tap, shown, there })),
    ),
  );
  const whileReading = READS.flatMap((reading) => changes.map((row) => ({ ...row, reading })));

  it.each(whileReading)(
    'shows $shown, $tap tapped while the sheet was reading $reading, "$there" saved there',
    async ({ shown, tap, press: tapIt, there, reading }) => {
      await act(() => save(shown));

      const option = () => (tap === 'Cleo’s box' ? choose(/^Only chosen people,/) : tapIt());
      await tapWhileReading(
        reading,
        sheet,
        () => save(there),
        () => tapWhileLocked(tap, option),
      );

      expect(now()).toBe(there);
    },
  );

  it.each(changes)(
    'shows $shown, $tap tapped before a new read, "$there" saved there',
    async ({ shown, tap, press: tapIt, asks, there }) => {
      const asked = asks(shown)!;
      await act(() => save(shown));

      const done = await tapBeforeANewRead(sheet, () => save(there), tapIt);

      expect(now()).toBe(there === shown ? asked : there);
      // The boxes saved there are in the sheet by "Done", so a tap among people asks for them too.
      const amongThere = there.startsWith('people:') && /chosen|Chosen|box/.test(tap);
      // Leaving a link is asked about instead.
      const answered = refusal() ?? screen.queryByText('Stop sharing by link?');
      if (done && there !== shown && there !== asked && !amongThere)
        expect(answered).not.toBeNull();
    },
  );

  it('holds a later save there against what it showed after a refusal', async () => {
    await act(() => save('lists'));
    await sheet.render();
    await sheet.open();
    await settle();
    await choose(/^Same as the lists,/);
    await act(() => save('people:Bo'));
    await press('button', 'Done');
    await settle();
    expect(refusal()).not.toBeNull();

    await act(() => save('only_me'));
    await reconnect();
    await press('button', 'Done');
    await settle();

    expect(now()).toBe('only_me');
    expect(refusal()).not.toBeNull();
    // Told again, so this one answers it.
    await press('button', 'Done');
    await settle();
    expect(now()).toBe('lists');
  });
});

describe('the sheet of a list', () => {
  const { id, now, save, SHOWN, THERE, TAPS } = listSheet;

  const sheet: Sheet = {
    render: async () => {
      await openApp(`/?category=${id()}`);
      await screen.findByRole('button', { name: 'Share' });
      await settle();
    },
    open: () => fireEvent.press(screen.getByRole('button', { name: 'Share' })),
    held: {
      'as it opens': [wishes, 'fetchWishes'],
      'on a new read': [wishes, 'fetchWishes'],
    },
  };
  const changes = SHOWN.flatMap((shown) =>
    TAPS.filter(({ tap }) => tap !== 'nothing').flatMap((tap) =>
      tap.asks(shown) === null ? [] : THERE.map((there) => ({ ...tap, shown, there })),
    ),
  );
  const whileReading = READS.flatMap((reading) => changes.map((row) => ({ ...row, reading })));

  it.each(whileReading)(
    'shows $shown, $tap tapped while the sheet was reading $reading, "$there" saved there',
    async ({ shown, tap, press: tapIt, there, reading }) => {
      await act(() => save(shown));

      const option = () => (tap === 'Cleo’s box' ? choose(/^Chosen people,/) : tapIt());
      await tapWhileReading(
        reading,
        sheet,
        () => save(there),
        () => tapWhileLocked(tap, option),
      );

      expect(now()).toBe(there);
    },
  );

  it.each(changes)(
    'shows $shown, $tap tapped before a new read, "$there" saved there',
    async ({ shown, tap, press: tapIt, asks, there }) => {
      const asked = asks(shown)!;
      await act(() => save(shown));

      const done = await tapBeforeANewRead(sheet, () => save(there), tapIt, {
        endsLink: shown === 'link',
      });

      expect(now()).toBe(there === shown ? asked : there);
      // The boxes saved there are in the sheet by "Done", so a tap among people asks for them too.
      const amongThere = there.startsWith('people:') && /chosen|Chosen|box/.test(tap);
      // Leaving a link is asked about instead.
      const answered = refusal() ?? screen.queryByText('Stop sharing by link?');
      if (done && there !== shown && there !== asked && !amongThere)
        expect(answered).not.toBeNull();
    },
  );

  it.each([
    ['a refusal', 'people:Bo'],
    ['being told of a link', 'link'],
  ])('holds a later save there against what it showed after %s', async (_case, first) => {
    await act(() => save('contacts'));
    await sheet.render();
    await sheet.open();
    await settle();
    await choose(/^All my contacts,/);
    await act(() => save(first));
    await press('button', 'Done');
    await settle();
    expect(refusal()).not.toBeNull();

    await act(() => save('private'));
    await reconnect();
    await press('button', 'Done');
    await settle();

    expect(now()).toBe('private');
    expect(refusal()).not.toBeNull();
    // Told again, so this one answers it.
    await press('button', 'Done');
    await settle();
    expect(now()).toBe('contacts');
  });
});

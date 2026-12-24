// "Who can see this?": a wish's own choice applies on "Done", wins over its lists, and Anna, Bo,
// Cleo and Dan see exactly what it says, also when a save fails half way.
import { onlineManager } from '@tanstack/react-query';
import { act } from '@testing-library/react-native';
import { router } from 'expo-router';
import { fireEvent, screen, waitFor, within } from 'expo-router/testing-library';
import { StyleSheet } from 'react-native';

import * as connections from '@/lib/api/connections';
import { ApiError } from '@/lib/api/errors';
import * as listItems from '@/lib/api/listItems';
import * as listLinkAccess from '@/lib/api/listLinkAccess';
import * as listShares from '@/lib/api/listShares';
import * as lists from '@/lib/api/lists';
import { canViewWish } from '@/lib/api/mock/rules';
import { PEOPLE } from '@/lib/api/mock/seed';
import { mock } from '@/lib/api/mock/server';
import * as reservations from '@/lib/api/reservations';
import * as wishAudience from '@/lib/api/wishAudience';
import * as wishes from '@/lib/api/wishes';
import type { WishAudienceMode } from '@/lib/api/types';
import { i18n } from '@/lib/i18n';

import { button, openAs, words } from '../helpers/screenQueries';
import { freshApp, listId, openApp, press, seededId } from '../helpers/setupScreens';
import { holdNextRead } from '../helpers/slowReads';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({ getPendingResultAsync: jest.fn(async () => null) }));

const { owner, contact: bo, otherContact: cleo, stranger: dan } = PEOPLE;

beforeAll(() => i18n.changeLanguage('en'));
beforeEach(freshApp);
afterEach(() => {
  jest.restoreAllMocks();
  onlineManager.setOnline(true);
});

const wish = (title: string) => mock.db.wishes.find((w) => w.id === seededId(title))!;
const chosen = (title: string) =>
  mock.db.wish_audience
    .filter((row) => row.wish_id === seededId(title))
    .map((row) => [bo, cleo].find((p) => p.id === row.person_id)!.name)
    .sort();
const seeing = (id: string) =>
  [bo, cleo, dan].filter((p) => canViewWish(mock.db, p.id, id)).map((p) => p.name);
const seenBy = (title: string) => seeing(seededId(title));
const openedLink = (category: string, personId: string) =>
  mock.db.list_link_access.push({ list_id: listId(category), user_id: personId, created_at: '' });

const radio = (name: RegExp) => screen.getByRole('radio', { name });
const choose = (name: RegExp) => fireEvent.press(radio(name));
const box = (name: string) => screen.getByRole('checkbox', { name });
const tick = (name: string) => fireEvent.press(box(name));
const SAME = /^Same as the lists,/;
const CHOSEN = /^Only chosen people,/;
const ONLY_ME = /^Only me,/;

const HEADER = 'Who can see this?';
const doneEnabled = () => waitFor(() => expect(button('Done')).toBeEnabled());
const closed = () =>
  waitFor(() => expect(screen.queryByRole('header', { name: HEADER })).toBeNull());
const changed = () => screen.findByText(/has changed since you looked/);
const settle = () => act(() => jest.advanceTimersByTimeAsync(1000));
const reconnect = async () => {
  await act(async () => {
    onlineManager.setOnline(false);
    onlineManager.setOnline(true);
  });
  await settle();
};
const label = (title: string) => new RegExp(`^Who can see “${title}”: `);
const pressLabel = async (title: string) =>
  fireEvent.press(await screen.findByRole('button', { name: label(title) }));
const read = () =>
  waitFor(() =>
    expect(screen.getAllByRole('radio').some((r) => r.props.accessibilityState.checked)).toBe(true),
  );

/** The sheet of one wish, from its label on my wishes, with what it starts on read. */
async function openSheet(title: string) {
  await openApp('/');
  await pressLabel(title);
  await read();
}

async function save() {
  await doneEnabled();
  await press('button', 'Done');
}

describe('the label of a wish', () => {
  it('is a button of its own beside the card’s, at least 48 dp to touch', async () => {
    await openApp('/');

    const open = await screen.findByRole('button', { name: 'Who can see “Sofa”: Only me' });
    const style = StyleSheet.flatten(open.props.style);

    expect(style.minHeight).toBeGreaterThanOrEqual(48);
    expect(style.minWidth).toBeGreaterThanOrEqual(48);
    for (let above = open.parent; above; above = above.parent) {
      expect(above.props.accessibilityRole).not.toBe('button');
    }
    await fireEvent.press(open);
    expect(await screen.findByRole('header', { name: HEADER })).toBeOnTheScreen();
    expect(screen).toHavePathname('/');
  });

  it('is drawn once on a card', async () => {
    await openApp('/');
    await screen.findByRole('button', { name: 'Who can see “Sofa”: Only me' });

    const buttons = screen.getAllByRole('button', { name: /^Who can see “.+”: Only me$/ });

    expect(screen.getAllByText('Only me', { includeHiddenElements: true })).toHaveLength(
      buttons.length,
    );
  });

  it('opens the sheet from the wish itself, as the button under it does', async () => {
    await openApp(`/wish/${seededId('Sofa')}`);
    await fireEvent.press(await screen.findByRole('button', { name: 'Who can see this: Only me' }));
    expect(await screen.findByRole('header', { name: HEADER })).toBeOnTheScreen();
    await press('button', 'Close');
    await closed();

    await press('button', HEADER);

    expect(await screen.findByRole('header', { name: HEADER })).toBeOnTheScreen();
  });
});

describe('the sheet of a wish', () => {
  it.each([
    ['Cookbook', SAME],
    ['Headphones', CHOSEN],
    ['Journal', ONLY_ME],
  ])('starts on the choice of %s, and says that it wins', async (title, name) => {
    await openSheet(title);

    expect(radio(name)).toBeChecked();
    expect(screen.getByText('Your choice here wins over the lists.')).toBeOnTheScreen();
  });

  it('says who "Same as the lists" is, list by list', async () => {
    await openSheet('Reading lamp');

    expect(
      screen.getByRole('radio', {
        name: 'Same as the lists, Via Christmas: all your contacts\nVia Home decor: Cleo',
      }),
    ).toBeChecked();
  });

  it('says so when no list of the wish is shared', async () => {
    await openSheet('Sofa');

    expect(radio(/^Same as the lists, Its lists are not shared/)).toBeOnTheScreen();
  });

  it('starts "Only chosen people" with the contacts who see it now', async () => {
    await openSheet('Cookbook');

    await choose(CHOSEN);

    expect(box('Bo')).toBeChecked();
    expect(box('Cleo')).toBeChecked();
    expect(radio(/^Only chosen people, Checked: Bo, Cleo\./)).toBeChecked();
  });

  it('counts a contact who came by link, and says that others cannot be checked', async () => {
    openedLink('Birthday', bo.id);
    openedLink('Birthday', dan.id);
    await openSheet('Coffee grinder');
    expect(screen.queryByText(/cannot be checked/)).toBeNull();

    await choose(CHOSEN);

    expect(box('Bo')).toBeChecked();
    expect(box('Cleo')).not.toBeChecked();
    expect(screen.queryByRole('checkbox', { name: 'Dan' })).toBeNull();
    expect(screen.getByText(/came by link .* cannot be checked/)).toBeOnTheScreen();
  });

  it('cannot save "Only chosen people" with nobody chosen', async () => {
    await openSheet('Sofa');

    await choose(CHOSEN);

    expect(screen.getByText('Check at least one person, or choose “Only me”.')).toBeOnTheScreen();
    expect(button('Done')).toBeDisabled();
    await tick('Bo');
    await doneEnabled();
  });

  it('shows no earlier choice of people, and takes it out when a new one is saved', async () => {
    mock.db.wish_audience.push({ wish_id: seededId('Sofa'), person_id: cleo.id });
    await openSheet('Sofa');
    await choose(CHOSEN);
    expect(box('Cleo')).not.toBeChecked();
    await tick('Bo');

    await save();

    await closed();
    expect(chosen('Sofa')).toEqual(['Bo']);
    expect(seenBy('Sofa')).toEqual(['Bo']);
  });

  it('writes nothing before "Done", and nothing when it is closed', async () => {
    const written = jest.spyOn(wishes, 'updateWish');
    const added = jest.spyOn(wishAudience, 'addWishAudience');
    await openSheet('Sofa');

    await choose(CHOSEN);
    await tick('Bo');
    await press('button', 'Close');

    await settle();
    expect(written).not.toHaveBeenCalled();
    expect(added).not.toHaveBeenCalled();
    expect(wish('Sofa').audience).toBe('lists');
  });

  it('waits for who has opened the links to be read again', async () => {
    await openSheet('Coffee grinder');
    await press('button', 'Close');
    await closed();
    openedLink('Birthday', bo.id);
    const opened = holdNextRead(listLinkAccess, 'fetchMyListLinkAccess');

    await pressLabel('Coffee grinder');
    await settle();

    expect(radio(CHOSEN)).toBeDisabled();
    await choose(CHOSEN);
    expect(radio(CHOSEN)).not.toBeChecked();
    expect(screen.queryByRole('checkbox', { name: 'Bo' })).toBeNull();
    await act(() => opened.arrive());
    await waitFor(() => expect(radio(CHOSEN)).toBeEnabled());
    await choose(CHOSEN);
    expect(box('Bo')).toBeChecked();

    // And "Done" waits while they are read again.
    opened.holdAgain();
    await reconnect();
    expect(screen.queryByRole('checkbox', { name: 'Bo' })).toBeNull();
    expect(button('Done')).toBeDisabled();
    await act(() => opened.arrive());
    await doneEnabled();
  });

  it('claims no choice when the sharing cannot be read', async () => {
    jest.spyOn(listLinkAccess, 'fetchMyListLinkAccess').mockRejectedValue(new ApiError('network'));
    await openApp('/');

    await pressLabel('Sofa');
    await settle();

    screen.getAllByRole('radio').forEach((r) => expect(r).not.toBeChecked());
    screen.getAllByRole('radio').forEach((r) => expect(r).toBeDisabled());
    expect(screen.getByRole('button', { name: 'Try again' })).toBeOnTheScreen();
    await choose(ONLY_ME);
    expect(radio(ONLY_ME)).not.toBeChecked();
    // Nothing was chosen, so "Done" only closes.
    const written = jest.spyOn(wishes, 'updateWish');
    await press('button', 'Done');
    await closed();
    expect(written).not.toHaveBeenCalled();
  });
});

// Also inside a list shared with everyone: "Christmas" is made that here, so that Dan sees it
// when the wish follows its lists.
describe('what others see after "Done"', () => {
  type Target = [string, RegExp, string[] | undefined, string[]];
  const targets: Target[] = [
    ['Same as the lists', SAME, undefined, ['Bo', 'Cleo', 'Dan']],
    ['Only chosen people, Bo', CHOSEN, ['Bo'], ['Bo']],
    ['Only me', ONLY_ME, undefined, []],
  ];
  const starts: [string, WishAudienceMode, string[]][] = [
    ['lists', 'lists', []],
    ['only me, with Cleo left from before', 'only_me', ['Cleo']],
    ['chosen Cleo', 'people', ['Cleo']],
  ];

  async function set(target: Target) {
    const [, option, people] = target;
    await choose(option);
    if (!people) return;
    for (const name of [bo.name, cleo.name]) {
      const ticked = box(name).props.accessibilityState.checked;
      if (ticked !== people.includes(name)) await tick(name);
    }
  }

  function arrange(audience: WishAudienceMode, rows: string[]) {
    mock.db.lists.find((l) => l.id === listId('Christmas'))!.share = 'public';
    wish('Cookbook').audience = audience;
    [bo, cleo]
      .filter((p) => rows.includes(p.name))
      .forEach((p) =>
        mock.db.wish_audience.push({ wish_id: seededId('Cookbook'), person_id: p.id }),
      );
  }

  it.each(
    starts.flatMap(([from, audience, rows]) =>
      targets.map((target) => [from, target[0], audience, rows, target] as const),
    ),
  )('from %s to %s', async (_from, _to, audience, rows, target) => {
    arrange(audience, rows);
    await openSheet('Cookbook');
    await set(target);

    await save();

    await closed();
    expect(seenBy('Cookbook')).toEqual(target[3]);
  });

  const WRITES = [
    [wishAudience, 'removeWishAudience'],
    [wishAudience, 'addWishAudience'],
    [wishes, 'updateWish'],
  ] as const;

  /** Breaks write number `at`, counted over all three kinds. */
  function breakWrite(at: number, lost: boolean) {
    let count = 0;
    WRITES.forEach(([module, name]) => {
      const api = module as unknown as Record<string, (...args: unknown[]) => Promise<unknown>>;
      const real = api[name];
      jest.spyOn(api, name).mockImplementation(async (...args) => {
        const mine = count;
        count += 1;
        if (mine !== at) return real(...args);
        if (lost) await real(...args);
        throw new ApiError('network');
      });
    });
    return () => count;
  }

  const cases = starts.flatMap(([from, audience, rows]) =>
    targets.flatMap((target) =>
      [0, 1, 2].flatMap((at) =>
        [false, true].map((lost) => [from, target[0], at, lost, audience, rows, target] as const),
      ),
    ),
  );

  it.each(cases)(
    'from %s to %s, write %i broken (answer lost: %s)',
    async (_from, _to, at, lost, audience, rows, target) => {
      arrange(audience, rows);
      const before = seenBy('Cookbook');
      const after = target[3];
      await openSheet('Cookbook');
      await set(target);
      await doneEnabled();
      const writes = breakWrite(at, lost);

      await press('button', 'Done');
      await settle();

      // Never too many: nobody who saw it neither before nor after sees it now.
      seenBy('Cookbook').forEach((name) => expect([...before, ...after]).toContain(name));

      // "Done" again finishes the job.
      if (writes() > at) {
        jest.restoreAllMocks();
        await doneEnabled();
        await press('button', 'Done');
        await settle();
      }
      await closed();
      expect(seenBy('Cookbook')).toEqual(after);
    },
  );
});

describe('a sheet of a wish that something has changed under', () => {
  it('does not add a contact who no longer sees it', async () => {
    mock.db.lists.find((l) => l.id === listId('Christmas'))!.share = 'people';
    for (const p of [bo, cleo]) {
      mock.db.list_shares.push({ list_id: listId('Christmas'), person_id: p.id });
    }
    await openSheet('Cookbook');
    await choose(CHOSEN);
    await doneEnabled();
    mock.db.list_shares.splice(
      mock.db.list_shares.findIndex((r) => r.person_id === bo.id),
      1,
    );

    await press('button', 'Done');

    expect(await changed()).toBeOnTheScreen();
    expect(chosen('Cookbook')).toEqual([]);
    expect(wish('Cookbook').audience).toBe('lists');
    await waitFor(() => expect(box('Bo')).not.toBeChecked());
    await save();
    await closed();
    expect(seenBy('Cookbook')).toEqual(['Cleo']);
  });

  it('saves what was tapped on the next "Done", once it has said so', async () => {
    await openSheet('Cookbook');
    await choose(SAME);
    await doneEnabled();
    wish('Cookbook').audience = 'only_me';
    await press('button', 'Done');
    await changed();

    await save();

    await closed();
    expect(wish('Cookbook').audience).toBe('lists');
  });

  it('reads the wish before the people, so a save between the two is not missed', async () => {
    await openSheet('Headphones');
    await choose(ONLY_ME);
    await doneEnabled();
    const slow = holdNextRead(wishes, 'fetchWish');
    await press('button', 'Done');
    await settle();
    await act(async () => {
      await wishAudience.addWishAudience({ wish_id: seededId('Headphones'), person_id: cleo.id });
      await wishes.updateWish(seededId('Headphones'), { audience: 'people' });
    });

    await act(async () => slow.arrive());

    expect(await changed()).toBeOnTheScreen();
    expect(wish('Headphones').audience).toBe('people');
  });

  it('does not put back a chosen person taken out on another phone', async () => {
    await openSheet('Headphones');
    await tick('Cleo');
    await doneEnabled();
    mock.db.wish_audience.splice(
      mock.db.wish_audience.findIndex((r) => r.person_id === bo.id),
      1,
    );

    await press('button', 'Done');

    expect(await changed()).toBeOnTheScreen();
    expect(chosen('Headphones')).toEqual([]);
    await save();
    await closed();
    expect(chosen('Headphones')).toEqual(['Cleo']);
  });

  it('does not share more through the lists than it said', async () => {
    wish('Sofa').audience = 'only_me';
    await openSheet('Sofa');
    await choose(SAME);
    await doneEnabled();
    mock.db.lists.find((l) => l.is_main && l.owner_id === owner.id)!.share = 'contacts';

    await press('button', 'Done');

    expect(await changed()).toBeOnTheScreen();
    expect(wish('Sofa').audience).toBe('only_me');
    expect(radio(/^Same as the lists, Via All: all your contacts/)).toBeChecked();
  });

  it('does not write over a choice made on another phone just before the switch', async () => {
    await openSheet('Sofa');
    await choose(CHOSEN);
    await tick('Bo');
    await doneEnabled();
    const write = holdNextRead(wishAudience, 'addWishAudience');
    await press('button', 'Done');
    await settle();
    wish('Sofa').audience = 'only_me';

    await act(() => write.arrive());

    expect(await changed()).toBeOnTheScreen();
    expect(wish('Sofa').audience).toBe('only_me');
  });

  it('does not close on a person added while it is being saved', async () => {
    await openSheet('Headphones');
    await tick('Bo');
    await tick('Cleo');
    await doneEnabled();
    const write = holdNextRead(wishAudience, 'addWishAudience');
    await press('button', 'Done');
    await settle();
    mock.db.wish_audience.push({ wish_id: seededId('Headphones'), person_id: bo.id });

    await act(() => write.arrive());

    expect(await changed()).toBeOnTheScreen();
  });

  it('gets past a contact who was removed', async () => {
    await openSheet('Sofa');
    await choose(CHOSEN);
    await tick('Bo');
    await tick('Cleo');
    await doneEnabled();
    mock.db.connections = mock.db.connections.filter((c) => ![c.user_a, c.user_b].includes(bo.id));

    await press('button', 'Done');
    await waitFor(() => expect(screen.queryByRole('checkbox', { name: 'Bo' })).toBeNull());
    await save();

    await closed();
    expect(chosen('Sofa')).toEqual(['Cleo']);
    expect(wish('Sofa').audience).toBe('people');
  });

  it('says that a deleted wish is gone, and offers no "Done"', async () => {
    await openSheet('Sofa');
    await choose(ONLY_ME);
    await doneEnabled();
    mock.db.wishes.splice(mock.db.wishes.indexOf(wish('Sofa')), 1);

    await press('button', 'Done');

    await waitFor(() => expect(screen.queryByRole('button', { name: 'Done' })).toBeNull());
    expect(screen.getByRole('header', { name: HEADER })).toBeOnTheScreen();
    expect(screen.getByText('It has been removed.')).toBeOnTheScreen();
  });
});

describe('the sheet while it cannot say', () => {
  const NOBODY = 'Check at least one person, or choose “Only me”.';

  it('keeps what was chosen on screen while it is saved', async () => {
    await openSheet('Sofa');
    await choose(CHOSEN);
    await tick('Bo');
    await doneEnabled();
    const write = holdNextRead(wishAudience, 'addWishAudience');

    await press('button', 'Done');
    await settle();

    expect(box('Bo')).toBeChecked();
    expect(radio(/^Only chosen people, Checked: Bo\./)).toBeChecked();
    expect(screen.queryByText(NOBODY)).toBeNull();
    // The line behind the sheet says it: in the sheet, nothing is being checked.
    const sheet = within(screen.getByTestId('wish-share-sheet'));
    expect(sheet.queryByText('Checking who can see this…')).toBeNull();
    await act(() => write.arrive());
    await closed();
  });

  it('asks for nobody to be checked when the reads have failed', async () => {
    await openSheet('Journal');
    await choose(CHOSEN);
    expect(screen.getByText(NOBODY)).toBeOnTheScreen();
    const failing = jest.spyOn(wishes, 'fetchWish').mockRejectedValue(new ApiError('network'));

    await reconnect();

    expect(screen.queryByText(NOBODY)).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
    screen.getAllByRole('radio').forEach((r) => expect(r).toBeDisabled());
    expect(button('Done')).toBeDisabled();
    failing.mockRestore();
    await fireEvent.press(
      within(screen.getByTestId('wish-share-sheet')).getByRole('button', { name: 'Try again' }),
    );
    await waitFor(() => expect(radio(CHOSEN)).toBeEnabled());
    await press('button', 'Close');
    await closed();
  });
});

describe('"Done" on "Only me"', () => {
  // The write is the trace another phone needs: a new wish's "Save" there must not share it.
  it.each([
    ['nothing was tapped', async () => {}],
    ['it was tapped', () => choose(ONLY_ME)],
  ])('is written although it was so already, when %s', async (_name, tap) => {
    const before = wish('Journal').updated_at;
    await openSheet('Journal');
    await tap();

    await save();

    await closed();
    expect(wish('Journal').updated_at > before).toBe(true);
    expect(wish('Journal').audience).toBe('only_me');
  });
});

describe('saving a wish’s choice', () => {
  it.each([
    ['only me', ONLY_ME, 'lists'],
    ['as the lists', SAME, 'only_me'],
  ] as const)(
    'does not close as %s when another choice was made right after',
    async (_name, option, other) => {
      wish('Sofa').audience = option === SAME ? 'only_me' : 'lists';
      await openSheet('Sofa');
      await choose(option);
      await doneEnabled();
      const write = holdNextRead(wishes, 'updateWish');
      await press('button', 'Done');
      await settle();
      await act(async () => write.answer());
      await settle();
      wish('Sofa').audience = other;

      await act(() => write.arrive());

      expect(await changed()).toBeOnTheScreen();
      expect(screen.getByRole('header', { name: HEADER })).toBeOnTheScreen();
    },
  );

  it('is done once by two presses, takes no tap on the way, and says "Checking…"', async () => {
    const written = jest.spyOn(wishes, 'updateWish');
    await openSheet('Sofa');
    await choose(ONLY_ME);
    await doneEnabled();
    mock.delayMs = 50;

    const done = button('Done');
    await fireEvent.press(done);
    await fireEvent.press(done);
    await choose(SAME);
    expect(radio(ONLY_ME)).toBeChecked();
    // Behind the sheet, so hidden from a screen reader while it is up.
    expect(
      await screen.findByRole('button', {
        name: /^Sofa, .*Checking…$/,
        includeHiddenElements: true,
      }),
    ).toBeOnTheScreen();

    await closed();
    expect(written).toHaveBeenCalledTimes(1);
  });

  it('is done once by two presses before the first is drawn', async () => {
    const written = jest.spyOn(wishes, 'updateWish');
    await openSheet('Sofa');
    await choose(ONLY_ME);
    await doneEnabled();
    mock.delayMs = 50;
    const done = button('Done');

    await act(async () => {
      void fireEvent.press(done);
      void fireEvent.press(done);
    });

    await closed();
    expect(written).toHaveBeenCalledTimes(1);
  });

  it('takes no tick on the way', async () => {
    await openSheet('Sofa');
    await choose(CHOSEN);
    await tick('Bo');
    await doneEnabled();
    const write = holdNextRead(wishAudience, 'addWishAudience');
    await press('button', 'Done');
    await settle();

    await tick('Bo');

    expect(box('Bo')).toBeChecked();
    await act(() => write.arrive());
    await closed();
  });

  it('tells of a failure after it is closed', async () => {
    await openSheet('Sofa');
    await choose(ONLY_ME);
    await doneEnabled();
    mock.network = 'offline';
    mock.delayMs = 50;

    await press('button', 'Done');
    await press('button', 'Close');

    expect(await screen.findByText('Who can see “Sofa” could not be saved.')).toBeOnTheScreen();
  });

  it('closes no sheet but its own when it is answered late', async () => {
    await openSheet('Sofa');
    await choose(ONLY_ME);
    await doneEnabled();
    const write = holdNextRead(wishes, 'updateWish');
    await press('button', 'Done');
    await settle();
    await press('button', 'Close');
    await pressLabel('Cookbook');

    await act(() => write.arrive());
    await settle();

    expect(screen.getByRole('header', { name: HEADER })).toBeOnTheScreen();
  });

  it('writes nothing more once the session is over', async () => {
    await openSheet('Sofa');
    await choose(CHOSEN);
    await tick('Bo');
    await doneEnabled();
    const first = holdNextRead(wishAudience, 'addWishAudience');
    const last = jest.spyOn(wishes, 'updateWish');
    await press('button', 'Done');
    await settle();
    await press('button', 'Close');
    await act(() => router.navigate('/me'));
    await press('button', 'Log out');
    await settle();
    mock.userId = owner.id;

    await act(() => first.arrive());
    await settle();

    expect(first.calls()).toBe(1);
    expect(last).not.toHaveBeenCalled();
  });

  it('is nowhere for Bo to open', async () => {
    await openAs(bo, `/wish/${seededId('Cookbook')}`);
    await screen.findByText('This wish is gone');

    expect(screen.queryByRole('button', { name: /Who can see/ })).toBeNull();
  });
});

describe('hiding a wish someone has reserved', () => {
  const API = {
    connections,
    listItems,
    listLinkAccess,
    lists,
    listShares,
    reservations,
    wishAudience,
    wishes,
  };

  /** What is asked of the server, in order. Ids differ between two seeds, so they are blanked. */
  function watchRequests() {
    const asked: string[] = [];
    Object.entries(API).forEach(([file, module]) => {
      const api = module as unknown as Record<string, (...args: unknown[]) => unknown>;
      Object.entries(api).forEach(([name, real]) => {
        jest.spyOn(api, name).mockImplementation((...args) => {
          const sent = JSON.stringify(args).replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, 'id');
          asked.push(`${file}.${name} ${sent}`);
          return real(...args);
        });
      });
    });
    return asked;
  }

  async function hide(reserved: boolean) {
    freshApp();
    const id = seededId('Cookbook');
    if (!reserved) mock.db.reservations = mock.db.reservations.filter((r) => r.wish_id !== id);
    const asked = watchRequests();
    const app = await openApp('/');
    await pressLabel('Cookbook');
    await read();
    const seen = [words()];
    await choose(ONLY_ME);
    await doneEnabled();
    seen.push(words());
    mock.delayMs = 50;
    await press('button', 'Done');
    seen.push(words());
    await closed();
    await settle();
    seen.push(words());
    await app.unmount();
    jest.restoreAllMocks();
    return { seen, asked };
  }

  it('looks and behaves the same as hiding one that nobody has', async () => {
    const reserved = await hide(true);
    const free = await hide(false);

    expect(reserved.asked.some((call) => call.startsWith('wishes.updateWish'))).toBe(true);
    expect(reserved.asked.some((call) => call.startsWith('reservations.'))).toBe(false);
    expect(reserved).toEqual(free);
  });
});

describe('the reads behind the sheet', () => {
  it('include nothing about reservations', async () => {
    const read1 = jest.spyOn(reservations, 'fetchReservations');
    const read2 = jest.spyOn(reservations, 'fetchMyReservations');
    jest.spyOn(lists, 'fetchLists');
    jest.spyOn(listShares, 'fetchMyListShares');
    jest.spyOn(listItems, 'fetchListItems');
    await openSheet('Cookbook');

    expect(read1).not.toHaveBeenCalled();
    expect(read2).not.toHaveBeenCalled();
  });
});

describe('a list opened to all contacts after the sheet showed who sees the wish', () => {
  it('is told, and "Same as the lists" is not saved without a word', async () => {
    const christmas = mock.db.lists.find((l) => l.id === listId('Christmas'))!;
    christmas.share = 'people';
    [bo, cleo].forEach((person) =>
      mock.db.list_shares.push({ list_id: christmas.id, person_id: person.id }),
    );
    wish('Cookbook').audience = 'only_me';
    await openAs(owner, '/');
    await fireEvent.press(
      await screen.findByRole('button', { name: /^Who can see “Cookbook”: Only me/ }),
    );
    await waitFor(() => expect(radio(SAME)).toHaveAccessibleName(/Via Christmas: Bo, Cleo/));
    await choose(SAME);

    await lists.updateListShare(christmas.id, 'contacts');
    await press('button', 'Done');

    expect(await screen.findByText(/^This has changed since you looked\./)).toBeOnTheScreen();
    expect(wish('Cookbook').audience).toBe('only_me');
  });
});

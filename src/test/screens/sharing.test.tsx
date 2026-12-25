// Sharing "All" and the categories: the choice applies on "Done", and Anna, Bo, Cleo and Dan
// see exactly what the sharing line says, also when a save fails half way.
import { act } from '@testing-library/react-native';
import { onlineManager } from '@tanstack/react-query';
import { router } from 'expo-router';
import { fireEvent, screen, waitFor, within } from 'expo-router/testing-library';

import { ApiError } from '@/lib/api/errors';
import * as listShares from '@/lib/api/listShares';
import * as lists from '@/lib/api/lists';
import { canViewList, canViewWish } from '@/lib/api/mock/rules';
import { PEOPLE, SEED_CODES } from '@/lib/api/mock/seed';
import { mock } from '@/lib/api/mock/server';
import * as reservations from '@/lib/api/reservations';
import * as wishesApi from '@/lib/api/wishes';
import type { ListShareMode } from '@/lib/api/types';
import { i18n } from '@/lib/i18n';

import { button, openAs, words } from '../helpers/screenQueries';
import { freshApp, listId, openApp, press, seededId } from '../helpers/setupScreens';
import { holdNextRead } from '../helpers/slowReads';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({ getPendingResultAsync: jest.fn(async () => null) }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));

const { owner, contact: bo, otherContact: cleo, stranger: dan } = PEOPLE;

beforeAll(() => i18n.changeLanguage('en'));
beforeEach(freshApp);
afterEach(() => {
  jest.restoreAllMocks();
  onlineManager.setOnline(true);
});

const list = (title: string) => mock.db.lists.find((l) => l.id === listId(title))!;
const chosen = (title: string) =>
  mock.db.list_shares
    .filter((row) => row.list_id === listId(title))
    .map((row) => [bo, cleo].find((p) => p.id === row.person_id)!.name)
    .sort();
const seenBy = (id: string) =>
  [bo, cleo, dan].filter((p) => canViewList(mock.db, p.id, id)).map((p) => p.name);

const radio = (name: RegExp) => screen.getByRole('radio', { name });
const choose = (name: RegExp) => fireEvent.press(radio(name));
const box = (name: string) => screen.getByRole('checkbox', { name });
const tick = (name: string) => fireEvent.press(box(name));
const ONLY_ME = /^Only me,/;
const EVERYONE = /^All my contacts,/;
const CHOSEN = /^Chosen people,/;
const LINK = /^Anyone with the link,/;

const doneEnabled = () => waitFor(() => expect(button('Done')).toBeEnabled());
const closed = (title: string) =>
  waitFor(() => expect(screen.queryByRole('header', { name: `Share “${title}”` })).toBeNull());
const failed = () => screen.findByText(/could not be saved\./);
const settle = () => act(() => jest.advanceTimersByTimeAsync(1000));
const reconnect = async () => {
  await act(async () => {
    onlineManager.setOnline(false);
    onlineManager.setOnline(true);
  });
  await settle();
};

const pressShare = async () =>
  fireEvent.press(await screen.findByRole('button', { name: 'Share' }));

/** The sharing sheet of a category, or of "All", with what it starts on read. */
async function openShare(title = 'All', person = owner) {
  const all = title === 'All';
  await openAs(person, all ? '/' : `/?category=${listId(title)}`);
  await screen.findByRole('header', { name: title });
  await pressShare();
  await waitFor(() =>
    expect(screen.getAllByRole('radio').some((r) => r.props.accessibilityState.checked)).toBe(true),
  );
}

describe('the sharing sheet', () => {
  it('opens from the sharing line', async () => {
    await openApp('/');
    await screen.findByText('Sofa');

    await press('button', 'Share “All”. Not shared, but others can see some wishes');

    expect(await screen.findByRole('header', { name: 'Share “All”' })).toBeOnTheScreen();
  });

  it('opens from a category’s menu', async () => {
    await openApp('/');
    await screen.findByText('Sofa');
    await fireEvent(button(/^Christmas$/), 'longPress');

    // The one in the menu, which lies over the one on the screen.
    await fireEvent.press(screen.getAllByRole('button', { name: 'Share' }).at(-1)!);

    expect(await screen.findByRole('header', { name: 'Share “Christmas”' })).toBeOnTheScreen();
  });

  it.each([
    ['All', ONLY_ME],
    ['Christmas', EVERYONE],
    ['Home decor', CHOSEN],
    ['Birthday', LINK],
  ])('starts on how %s is shared now', async (title, name) => {
    await openShare(title);

    expect(radio(name)).toBeChecked();
  });

  it('writes nothing before "Done", and nothing when it is closed', async () => {
    const write = jest.spyOn(lists, 'updateListShare');
    await openShare();

    await choose(EVERYONE);
    await press('button', 'Close');

    await settle();
    expect(write).not.toHaveBeenCalled();
    expect(mock.db.lists.find((l) => l.is_main && l.owner_id === owner.id)!.share).toBe('private');
  });

  it('writes nothing on "Done" when nothing was changed', async () => {
    const write = jest.spyOn(lists, 'updateListShare');
    await openShare('Christmas');

    await choose(CHOSEN);
    await choose(EVERYONE);
    await press('button', 'Done');

    await closed('Christmas');
    expect(write).not.toHaveBeenCalled();
  });

  it('shares "All" with all my contacts, and the line says so', async () => {
    await openShare();
    await choose(EVERYONE);
    await doneEnabled();

    await press('button', 'Done');

    await closed('All');
    expect(await screen.findByText('Shared with all your contacts')).toBeOnTheScreen();
    expect(seenBy(mock.db.lists.find((l) => l.is_main && l.owner_id === owner.id)!.id)).toEqual([
      'Bo',
      'Cleo',
    ]);
  });

  it('shares with chosen people, and names them', async () => {
    await openShare('Present for Bo');
    await choose(CHOSEN);
    await tick('Bo');

    expect(radio(/^Chosen people, Checked: Bo/)).toBeChecked();
    await doneEnabled();
    await press('button', 'Done');

    await closed('Present for Bo');
    expect(await screen.findByText('Shared with Bo')).toBeOnTheScreen();
    expect(seenBy(listId('Present for Bo'))).toEqual(['Bo']);
  });

  it('cannot save "Chosen people" with nobody chosen', async () => {
    await openShare('Christmas');
    await choose(CHOSEN);

    expect(screen.getByText('Check at least one person, or choose “Only me”.')).toBeOnTheScreen();
    expect(button('Done')).toBeDisabled();
    await tick('Bo');
    await doneEnabled();
    await tick('Bo');
    expect(button('Done')).toBeDisabled();
  });

  it('shows an earlier choice of people before it is used again', async () => {
    mock.db.list_shares.push({ list_id: listId('Christmas'), person_id: cleo.id });
    await openShare('Christmas');

    await choose(CHOSEN);

    expect(box('Cleo')).toBeChecked();
    expect(box('Bo')).not.toBeChecked();
  });

  it('holds "Done" until the earlier choice has been read', async () => {
    await openAs(owner, `/?category=${listId('Christmas')}`);
    await screen.findByText('Shared with all your contacts');
    // Chosen on another phone, after the screen was read.
    mock.db.list_shares.push({ list_id: listId('Christmas'), person_id: cleo.id });
    const read = holdNextRead(listShares, 'fetchMyListShares');

    await pressShare();

    // No choice is taken before the earlier one is read.
    expect(radio(CHOSEN)).toBeDisabled();
    await choose(CHOSEN);
    expect(radio(CHOSEN)).not.toBeChecked();
    await act(() => read.arrive());
    await waitFor(() => expect(radio(CHOSEN)).toBeEnabled());
    await choose(CHOSEN);
    expect(box('Cleo')).toBeChecked();
    await doneEnabled();

    // And "Done" waits while it is read again.
    read.holdAgain();
    await reconnect();
    expect(button('Done')).toBeDisabled();
    expect(box('Cleo')).toBeDisabled();
    await tick('Cleo');
    await act(() => read.arrive());
    await doneEnabled();
    expect(box('Cleo')).toBeChecked();
  });

  it('takes no choice after a new read fails, until "Try again", and can be closed', async () => {
    await openShare();
    await choose(ONLY_ME);
    const read = jest.spyOn(wishesApi, 'fetchWishes').mockRejectedValue(new ApiError('network'));
    await reconnect();

    screen.getAllByRole('radio').forEach((r) => expect(r).toBeDisabled());
    expect(button('Done')).toBeDisabled();
    expect(
      within(screen.getByTestId('share-sheet')).getByRole('button', { name: 'Try again' }),
    ).toBeOnTheScreen();
    read.mockRestore();
    await fireEvent.press(
      within(screen.getByTestId('share-sheet')).getByRole('button', { name: 'Try again' }),
    );
    await waitFor(() => expect(radio(ONLY_ME)).toBeEnabled());
    await press('button', 'Close');
    await closed('Christmas');
    expect(list('Christmas').share).toBe('contacts');
  });

  it('claims no choice when the sharing cannot be read, and offers "Try again"', async () => {
    jest.spyOn(listShares, 'fetchMyListShares').mockRejectedValue(new ApiError('network'));
    await openAs(owner, '/');
    await screen.findByText('Sofa');

    await pressShare();

    const sheet = within(await screen.findByTestId('share-sheet'));
    expect(await sheet.findByRole('button', { name: 'Try again' })).toBeOnTheScreen();
    expect(screen.queryByRole('radio', { checked: true })).toBeNull();
  });

  it('says so when there are no contacts to choose', async () => {
    await openAs(dan, '/');
    await screen.findByText('Tent');
    await pressShare();
    await screen.findByRole('radio', { name: ONLY_ME, checked: true });

    await choose(CHOSEN);

    expect(screen.getByText('No contacts yet.')).toBeOnTheScreen();
    expect(screen.getByText('Invite someone with “Invite” on People.')).toBeOnTheScreen();
    expect(button('Done')).toBeDisabled();
  });

  it('says that "All" holds every wish', async () => {
    await openShare();

    await choose(EVERYONE);

    expect(words()).toContain(
      '“All” holds every wish, so they see them all. A wish with its own choice follows that instead.',
    );
  });

  it('says that "All" shows a category’s wishes to its people', async () => {
    mock.db.lists.find((l) => l.is_main && l.owner_id === owner.id)!.share = 'contacts';
    await openShare('Christmas');

    await choose(ONLY_ME);

    expect(words()).toContain(
      '“All” is shared with all your contacts, so they see these wishes whatever you choose here.',
    );
    expect(words()).toContain('Wishes with their own choice keep it.');
  });

  it('names nobody for a choice of people that is not chosen', async () => {
    mock.db.list_shares.push({ list_id: listId('Christmas'), person_id: cleo.id });
    await openShare('Christmas');

    expect(radio(/^Chosen people, Only the contacts you check\./)).not.toBeChecked();
  });

  it('is checking, not unknown, while "All" is being read', async () => {
    await openShare('Christmas');
    await choose(CHOSEN);
    await tick('Bo');
    await doneEnabled();
    mock.delayMs = 50;

    await press('button', 'Done');

    expect(
      await screen.findByText('Checking who can see “All”, and with it these wishes…'),
    ).toBeOnTheScreen();
    await closed('Christmas');
  });

  it('says nothing of a category that is gone', async () => {
    await openShare('Christmas');
    await choose(ONLY_ME);
    await doneEnabled();
    mock.db.lists.splice(mock.db.lists.indexOf(list('Christmas')), 1);

    await press('button', 'Done');

    expect(await screen.findByText('This category has been deleted.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Done' })).toBeNull();
    expect(screen.getByRole('header', { name: 'Share “Christmas”' })).toBeOnTheScreen();
  });

  it('is saved once by two presses, and takes no tap on the way', async () => {
    const write = jest.spyOn(lists, 'updateListShare');
    await openShare();
    await choose(EVERYONE);
    await doneEnabled();
    mock.delayMs = 50;

    const done = button('Done');
    await fireEvent.press(done);
    await fireEvent.press(done);
    await choose(ONLY_ME);
    expect(radio(EVERYONE)).toBeChecked();

    await closed('All');
    expect(write).toHaveBeenCalledTimes(1);
  });

  it('keeps what was chosen on screen while it is saved', async () => {
    await openShare('Christmas');
    await choose(CHOSEN);
    await tick('Bo');
    await doneEnabled();
    const write = holdNextRead(listShares, 'addListShare');

    await press('button', 'Done');
    await settle();

    expect(box('Bo')).toBeChecked();
    expect(screen.queryByText('Check at least one person, or choose “Only me”.')).toBeNull();
    await act(() => write.arrive());
    await closed('Christmas');
  });

  it('tells of a failure after it is closed', async () => {
    await openShare();
    await choose(EVERYONE);
    await doneEnabled();
    mock.network = 'offline';
    mock.delayMs = 50;

    await press('button', 'Done');
    await press('button', 'Close');

    expect(await screen.findByText('Who sees “All” could not be saved.')).toBeOnTheScreen();
  });

  it('writes nothing more once the session is over', async () => {
    const write = jest.spyOn(lists, 'updateListShare');
    await openShare('Christmas');
    await choose(CHOSEN);
    await tick('Bo');
    await doneEnabled();
    mock.delayMs = 50;

    await press('button', 'Done');
    await press('button', 'Close');
    await act(() => router.navigate('/me'));
    await press('button', 'Log out');
    await settle();

    expect(write).not.toHaveBeenCalled();
  });

  // The same person, back after a log out, is another session.
  it('stops between two writes when the session ends', async () => {
    await openShare('Christmas');
    await choose(CHOSEN);
    await tick('Bo');
    await doneEnabled();
    const first = holdNextRead(listShares, 'addListShare');
    const last = jest.spyOn(lists, 'updateListShare');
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

  it('undoes nothing done on another phone when nothing was tapped', async () => {
    await openShare('Christmas');
    list('Christmas').share = 'private';

    await press('button', 'Done');

    await closed('Christmas');
    await settle();
    expect(list('Christmas').share).toBe('private');
  });

  it('claims no choice from a read that has since failed', async () => {
    await openAs(owner, `/?category=${listId('Christmas')}`);
    await screen.findByText('Shared with all your contacts');
    jest.spyOn(lists, 'fetchLists').mockRejectedValue(new ApiError('network'));

    await pressShare();
    await settle();

    expect(radio(EVERYONE)).not.toBeChecked();
    expect(
      within(screen.getByTestId('share-sheet')).getByRole('button', { name: 'Try again' }),
    ).toBeOnTheScreen();
  });

  it('holds "Done" while an earlier change is on its way', async () => {
    await openShare();
    await choose(EVERYONE);
    await doneEnabled();
    const write = holdNextRead(lists, 'updateListShare');
    await press('button', 'Done');
    await press('button', 'Close');

    await pressShare();
    await settle();

    // No choice is taken, so "Done" has nothing to save over the change on its way.
    expect(radio(ONLY_ME)).toBeDisabled();
    await choose(ONLY_ME);
    expect(radio(ONLY_ME)).not.toBeChecked();
    await press('button', 'Done');
    await settle();
    expect(write.calls()).toBe(1);
    await act(() => write.arrive());
  });

  it('gets past a contact who was removed on another phone', async () => {
    await openShare('Present for Bo');
    await choose(CHOSEN);
    await tick('Bo');
    await tick('Cleo');
    await doneEnabled();
    mock.db.connections = mock.db.connections.filter((c) => ![c.user_a, c.user_b].includes(bo.id));

    await press('button', 'Done');
    await failed();
    await waitFor(() => expect(screen.queryByRole('checkbox', { name: 'Bo' })).toBeNull());
    await doneEnabled();
    await press('button', 'Done');

    await closed('Present for Bo');
    expect(chosen('Present for Bo')).toEqual(['Cleo']);
    expect(list('Present for Bo').share).toBe('people');
  });

  it('reads nothing about reservations', async () => {
    const read = jest.spyOn(reservations, 'fetchReservations');
    const mine = jest.spyOn(reservations, 'fetchMyReservations');
    await openShare('Christmas');
    await choose(ONLY_ME);
    await doneEnabled();
    await press('button', 'Done');
    await closed('Christmas');

    expect(words()).not.toMatch(/buying|I'll buy|Reserved:|Undo/);
    expect(read).not.toHaveBeenCalled();
    expect(mine).not.toHaveBeenCalled();
  });
});

describe('leaving "Anyone with the link"', () => {
  const question = () => screen.findByRole('header', { name: 'Stop sharing by link?' });

  it('asks first, and keeps the link on "Cancel"', async () => {
    await openShare('Birthday');
    await choose(EVERYONE);
    await doneEnabled();

    await press('button', 'Done');
    await question();
    await press('button', 'Cancel');

    await settle();
    expect(list('Birthday').share).toBe('link');
    expect(mock.db.list_links[0].code).toBe(SEED_CODES.birthdayLink);
  });

  it('ends the link once confirmed', async () => {
    await openShare('Birthday');
    await choose(ONLY_ME);
    await doneEnabled();
    await press('button', 'Done');
    await question();

    await press('button', 'Stop the link');

    await closed('Birthday');
    expect(list('Birthday').share).toBe('private');
    expect(mock.db.list_links).toEqual([]);
  });

  it('is not asked for a list that keeps its link', async () => {
    await openShare('Birthday');
    await choose(EVERYONE);
    await choose(LINK);

    await press('button', 'Done');

    await closed('Birthday');
    expect(list('Birthday').share).toBe('link');
  });

  it('is asked before a link made meanwhile on another phone is ended', async () => {
    await openShare();
    await choose(EVERYONE);
    await doneEnabled();
    const main = mock.db.lists.find((l) => l.is_main && l.owner_id === owner.id)!;
    main.share = 'link';

    await press('button', 'Done');

    expect(await screen.findByText(/is now shared by link/)).toBeOnTheScreen();
    expect(main.share).toBe('link');
    await doneEnabled();
    await press('button', 'Done');
    await question();
  });
});

// Every change from one choice to another, broken at each of its writes, both when the write
// is refused and when it goes through and only its answer is lost.
describe('a save that stops half way', () => {
  type Start = { share: ListShareMode; rows: (typeof bo)[] };
  type Target = { option: RegExp; people?: string[]; share: ListShareMode };
  const starts: Record<string, Start> = {
    'only me': { share: 'private', rows: [] },
    'only me, with Bo left from before': { share: 'private', rows: [bo] },
    contacts: { share: 'contacts', rows: [] },
    'contacts, with Bo left from before': { share: 'contacts', rows: [bo] },
    'chosen Bo': { share: 'people', rows: [bo] },
    'chosen Bo and Cleo': { share: 'people', rows: [bo, cleo] },
    link: { share: 'link', rows: [bo] },
  };
  const targets: Record<string, Target> = {
    'only me': { option: ONLY_ME, share: 'private' },
    contacts: { option: EVERYONE, share: 'contacts' },
    'chosen Cleo': { option: CHOSEN, people: ['Cleo'], share: 'people' },
    'chosen Bo and Cleo': { option: CHOSEN, people: ['Bo', 'Cleo'], share: 'people' },
    'a link': { option: LINK, share: 'link' },
  };
  const WRITES = [
    [listShares, 'removeListShare'],
    [listShares, 'addListShare'],
    [lists, 'updateListShare'],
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

  const sharingLine = (viewers: string[], share: ListShareMode) => {
    if (share === 'link') return 'Shared with anyone who has the link';
    if (share === 'contacts') return 'Shared with all your contacts';
    if (share === 'people' && viewers.length) return `Shared with ${viewers.join(', ')}`;
    // "All" is private here, and no wish of "Christmas" is in another shared category
    // but "Reading lamp", in "Home decor".
    return 'Not shared, but others can see some wishes';
  };

  const cases = Object.keys(starts).flatMap((from) =>
    Object.keys(targets).flatMap((to) =>
      [0, 1, 2].flatMap((at) => [false, true].map((lost) => [from, to, at, lost] as const)),
    ),
  );

  it.each(cases)('from %s to %s, write %i broken (answer lost: %s)', async (from, to, at, lost) => {
    const start = starts[from];
    const target = targets[to];
    // "Christmas", with Dan through the door when it starts on a link.
    const id = listId('Christmas');
    list('Christmas').share = start.share;
    start.rows.forEach((p) => mock.db.list_shares.push({ list_id: id, person_id: p.id }));
    if (start.share === 'link')
      mock.db.list_link_access.push({ list_id: id, user_id: dan.id, created_at: '' });
    const before = seenBy(id);
    // A link reaches nobody new until it is opened, and a list that has one keeps who has.
    const after =
      target.share === 'private'
        ? []
        : target.share === 'link'
          ? start.share === 'link'
            ? before
            : []
          : (target.people ?? [bo.name, cleo.name]);

    await openShare('Christmas');
    await choose(target.option);
    if (target.people) {
      for (const name of [bo.name, cleo.name]) {
        const ticked = box(name).props.accessibilityState.checked;
        if (ticked !== target.people.includes(name)) await tick(name);
      }
    }
    await doneEnabled();
    const writes = breakWrite(at, lost);
    await press('button', 'Done');
    const ends = () => screen.queryByRole('button', { name: 'Stop the link' });
    if (ends()) await press('button', 'Stop the link');
    await settle();

    // Never too many: nobody who saw it neither before nor after sees it now.
    const now = seenBy(id);
    now.forEach((name) => expect([...before, ...after]).toContain(name));
    // Someone new gets in only if chosen.
    now.filter((name) => !before.includes(name)).forEach((name) => expect(after).toContain(name));
    // And the line says who it is.
    expect(words()).toContain(sharingLine(now, list('Christmas').share));

    // "Done" again finishes the job.
    if (writes() > at) {
      jest.restoreAllMocks();
      if (screen.queryByRole('button', { name: 'Done' })) {
        await doneEnabled();
        await press('button', 'Done');
        if (ends()) await press('button', 'Stop the link');
        await settle();
      }
    }
    // A new link is shown before the sheet is left.
    if (target.share === 'link' && screen.queryByRole('button', { name: 'Done' })) {
      await doneEnabled();
      await press('button', 'Done');
    }
    await closed('Christmas');
    expect(seenBy(id)).toEqual(after);
    expect(list('Christmas').share).toBe(target.share);
  });
});

const FILED = 'Not shared, but others can see some wishes';
const BY_ALL = 'Others can also see some wishes, through a shared category or a wish’s own choice.';
const BY_CATEGORY =
  'Others can also see some of these wishes, through another shared category or a wish’s own choice.';

const main = () => mock.db.lists.find((l) => l.is_main && l.owner_id === owner.id)!;
const file = (wish: string, category: string) =>
  mock.db.list_items.push({ list_id: listId(category), wish_id: seededId(wish), created_at: '' });
/** Who sees at least one of the wishes in a list, Dan having opened no link. */
const seeingWishes = (id: string) =>
  [bo, cleo, dan]
    .filter((p) =>
      mock.db.wishes
        .filter((w) => w.owner_id === owner.id)
        .filter(
          (w) =>
            main().id === id ||
            mock.db.list_items.some((i) => i.list_id === id && i.wish_id === w.id),
        )
        .some((w) => canViewWish(mock.db, p.id, w.id)),
    )
    .map((p) => p.name);

describe('the note about others who see the wishes', () => {
  const none = (text: string) => expect(screen.queryByText(text)).toBeNull();

  it.each([ONLY_ME, EVERYONE, CHOSEN])('is under "All" for %s', async (option) => {
    await openShare();

    await choose(option);

    // "Birthday" is shared by link, which reaches more than any of these.
    expect(screen.getByText(BY_ALL)).toBeOnTheScreen();
  });

  it('is not under "All" when nobody else sees anything', async () => {
    list('Birthday').share = 'private';
    await openShare();

    await choose(EVERYONE);

    none(BY_ALL);
    await choose(ONLY_ME);
    expect(screen.getByText(BY_ALL)).toBeOnTheScreen();
  });

  it.each([ONLY_ME, EVERYONE, CHOSEN])('is under a category for %s', async (option) => {
    file('Coffee grinder', 'Christmas');
    await openShare('Christmas');

    await choose(option);

    expect(screen.getByText(BY_CATEGORY)).toBeOnTheScreen();
  });

  it('is under a category that keeps its link', async () => {
    file('Coffee grinder', 'Christmas');
    await openShare('Birthday');

    expect(screen.getByText(BY_CATEGORY)).toBeOnTheScreen();
  });

  it('is under a category for a wish’s own choice', async () => {
    file('Headphones', 'Present for Bo');
    await openShare('Present for Bo');

    expect(screen.getByText(BY_CATEGORY)).toBeOnTheScreen();
  });

  it('is not under a category that says it all itself', async () => {
    await openShare('Present for Bo');

    none(BY_CATEGORY);
    await choose(EVERYONE);
    none(BY_CATEGORY);
  });

  it('counts the people checked and not yet saved', async () => {
    // Only Bo sees the headphones, by their own choice.
    file('Headphones', 'Present for Bo');
    await openShare('Present for Bo');
    await choose(CHOSEN);
    expect(screen.getByText(BY_CATEGORY)).toBeOnTheScreen();

    await tick('Bo');

    none(BY_CATEGORY);
  });

  it('does not say who "they" are while nobody is checked', async () => {
    await openShare();

    await choose(CHOSEN);

    expect(screen.queryByText(/so they see them all/)).toBeNull();
    await tick('Bo');
    expect(screen.getByText(/so they see them all/)).toBeOnTheScreen();
  });

  it('holds "Done" until the wishes have been read too', async () => {
    await openAs(owner, `/?category=${listId('Christmas')}`);
    await screen.findByText('Shared with all your contacts');
    const read = holdNextRead(wishesApi, 'fetchWishes');

    await pressShare();

    expect(radio(ONLY_ME)).toBeDisabled();
    await choose(ONLY_ME);
    expect(radio(ONLY_ME)).not.toBeChecked();
    await act(() => read.arrive());
    await waitFor(() => expect(radio(ONLY_ME)).toBeEnabled());
    await choose(ONLY_ME);
    await doneEnabled();

    // And "Done" waits while they are read again.
    read.holdAgain();
    await reconnect();
    expect(button('Done')).toBeDisabled();
    await act(() => read.arrive());
    await doneEnabled();
  });
});

describe('the line under a list that is not shared', () => {
  it.each([
    ['All', 'its categories', () => {}, ['Bo', 'Cleo']],
    [
      'All',
      'a wish’s own choice',
      () => mock.db.lists.forEach((l) => (l.share = 'private')),
      ['Bo'],
    ],
    ['Present for Bo', '"All"', () => (main().share = 'contacts'), ['Bo', 'Cleo']],
    ['Present for Bo', 'another category', () => file('Wool socks', 'Home decor'), ['Cleo']],
    ['Present for Bo', 'a wish’s own choice', () => file('Headphones', 'Present for Bo'), ['Bo']],
  ])('of %s says that others see wishes, through %s', async (title, _by, arrange, who) => {
    arrange();
    const id = title === 'All' ? main().id : listId(title);
    expect(seenBy(id)).toEqual([]);
    expect(seeingWishes(id)).toEqual(who);

    await openAs(owner, title === 'All' ? '/' : `/?category=${id}`);

    expect(await screen.findByText(FILED)).toBeOnTheScreen();
    expect(screen.queryByText('Only you can see this')).toBeNull();
  });

  it.each(['All', 'Present for Bo'])(
    'of %s says "Only you" when Bo, Cleo and Dan see nothing in it',
    async (title) => {
      mock.db.lists.forEach((l) => (l.share = 'private'));
      mock.db.wishes.forEach((w) => (w.audience = 'lists'));
      const id = title === 'All' ? main().id : listId(title);
      expect([...seenBy(id), ...seeingWishes(id)]).toEqual([]);

      await openAs(owner, title === 'All' ? '/' : `/?category=${id}`);

      expect(await screen.findByText('Only you can see this')).toBeOnTheScreen();
    },
  );
});

describe('what others see', () => {
  it.each([
    [bo, ['Christmas'], ['Home decor', 'Present for Bo', 'Birthday']],
    [cleo, ['Christmas', 'Home decor'], ['Present for Bo', 'Birthday']],
  ])('%o sees only the lists shared with them', async (person, shown, hidden) => {
    await openAs(person, `/person/${owner.id}`);
    await screen.findByRole('button', { name: shown[0] });

    shown.forEach((name) => expect(button(name)).toBeOnTheScreen());
    hidden.forEach((name) => expect(screen.queryByRole('button', { name })).toBeNull());
    // No count of anything, so none that includes what is hidden.
    expect(words()).not.toMatch(/\+\d|\b\d+ (wishes|more)/);
    expect(within(screen.container).queryByRole('button', { name: 'Share' })).toBeNull();
  });
});

describe('the delete question for a category', () => {
  const ask = async () => {
    await openApp(`/?category=${listId('Christmas')}`);
    await screen.findByText('Shared with all your contacts');
    await press('button', 'Options for Christmas');
  };

  it('reads the sharing again', async () => {
    await ask();
    list('Christmas').share = 'link';

    await press('button', 'Delete category');

    expect(await screen.findByText(/and its link stops working/)).toBeOnTheScreen();
  });

  it('does not rule out a link while the sharing is not known', async () => {
    await ask();
    jest.spyOn(lists, 'fetchLists').mockRejectedValue(new ApiError('network'));

    await press('button', 'Delete category');
    await settle();

    expect(screen.getByText(/If it is shared by link, the link stops working/)).toBeOnTheScreen();
  });

  it('does not rule out a link while the sharing is being read', async () => {
    await ask();
    const read = holdNextRead(lists, 'fetchLists');

    await press('button', 'Delete category');
    await settle();

    expect(screen.getByText(/If it is shared by link, the link stops working/)).toBeOnTheScreen();
    await act(() => read.arrive());
  });

  it('does not rule out a link while the sharing is being written', async () => {
    await openShare('Christmas');
    await choose(ONLY_ME);
    await doneEnabled();
    const write = holdNextRead(lists, 'updateListShare');
    await press('button', 'Done');
    await press('button', 'Close');
    await settle();
    await press('button', 'Options for Christmas');

    await press('button', 'Delete category');
    await settle();

    expect(screen.getByText(/If it is shared by link, the link stops working/)).toBeOnTheScreen();
    await act(() => write.arrive());
  });
});

describe('a sheet that something has changed under', () => {
  const changed = () => screen.findByText(/has changed since you looked/);
  const rows = (title: string) => mock.db.list_shares.filter((r) => r.list_id === listId(title));
  const takeOut = (title: string, personId: string) => {
    const row = rows(title).find((r) => r.person_id === personId)!;
    mock.db.list_shares.splice(mock.db.list_shares.indexOf(row), 1);
  };
  const putIn = (title: string, personId: string) =>
    mock.db.list_shares.push({ list_id: listId(title), person_id: personId });

  /** "Christmas", shared with Bo alone, with its sheet open. */
  async function openWithBo() {
    list('Christmas').share = 'people';
    putIn('Christmas', bo.id);
    await openShare('Christmas');
  }

  it('saves what was tapped on the next "Done", once it has said so', async () => {
    await openShare('Christmas');
    await choose(ONLY_ME);
    await doneEnabled();
    list('Christmas').share = 'people';
    await press('button', 'Done');
    await changed();
    await doneEnabled();

    await press('button', 'Done');

    await closed('Christmas');
    expect(list('Christmas').share).toBe('private');
  });

  it('asks about a link made meanwhile, and then ends it', async () => {
    await openShare('Christmas');
    await choose(ONLY_ME);
    await doneEnabled();
    await act(async () => void (await lists.updateListShare(listId('Christmas'), 'link')));
    await press('button', 'Done');
    await screen.findByText(/now shared by link/);
    await doneEnabled();
    await press('button', 'Done');

    await fireEvent.press(await screen.findByRole('button', { name: 'Stop the link' }));

    await closed('Christmas');
    expect(list('Christmas').share).toBe('private');
  });

  it('reads the list before the people, so a save between the two is not missed', async () => {
    await openWithBo();
    await choose(ONLY_ME);
    await doneEnabled();
    const slow = holdNextRead(lists, 'fetchList');
    await press('button', 'Done');
    await settle();
    await act(async () => {
      await listShares.addListShare({ list_id: listId('Christmas'), person_id: cleo.id });
      await lists.updateListShare(listId('Christmas'), 'people');
    });

    await act(async () => slow.arrive());

    expect(await changed()).toBeOnTheScreen();
    expect(list('Christmas').share).toBe('people');
  });

  it('does not put back a person taken out on another phone', async () => {
    await openWithBo();
    await tick('Cleo');
    await doneEnabled();
    takeOut('Christmas', bo.id);

    await press('button', 'Done');

    expect(await changed()).toBeOnTheScreen();
    expect(chosen('Christmas')).toEqual([]);
    // The sheet follows what is read, and says who it will be.
    await waitFor(() => expect(box('Bo')).not.toBeChecked());
    expect(radio(/^Chosen people, Checked: Cleo\./)).toBeChecked();
    await doneEnabled();
    await press('button', 'Done');
    await closed('Christmas');
    expect(chosen('Christmas')).toEqual(['Cleo']);
  });

  it('does not close on a person added on another phone', async () => {
    await openWithBo();
    await tick('Bo');
    await tick('Bo');
    putIn('Christmas', cleo.id);

    await press('button', 'Done');

    expect(await changed()).toBeOnTheScreen();
    await waitFor(() => expect(box('Cleo')).toBeChecked());
    expect(chosen('Christmas')).toEqual(['Bo', 'Cleo']);
  });

  it('follows the reads for a person tapped off and on again', async () => {
    await openWithBo();
    await tick('Bo');
    await tick('Bo');
    await tick('Cleo');
    await doneEnabled();
    takeOut('Christmas', bo.id);

    await press('button', 'Done');

    expect(await changed()).toBeOnTheScreen();
    expect(chosen('Christmas')).toEqual([]);
  });

  it('does not close as saved on a link that is gone', async () => {
    await openShare('Birthday');
    await choose(EVERYONE);
    await choose(LINK);
    list('Birthday').share = 'private';

    await press('button', 'Done');

    expect(await changed()).toBeOnTheScreen();
    // What was tapped stays, and no link has been made.
    expect(radio(LINK)).toBeChecked();
    expect(mock.db.list_links).toHaveLength(1);
    expect(list('Birthday').share).toBe('private');
  });

  it('makes a new link on the next "Done", which answers the message', async () => {
    await openShare('Birthday');
    await choose(EVERYONE);
    await choose(LINK);
    list('Birthday').share = 'private';
    await press('button', 'Done');
    await changed();
    await doneEnabled();

    await press('button', 'Done');
    await settle();

    expect(list('Birthday').share).toBe('link');
  });

  it('does not close when someone is added while it is being saved', async () => {
    await openShare('Present for Bo');
    await choose(CHOSEN);
    await tick('Bo');
    await doneEnabled();
    const write = holdNextRead(listShares, 'addListShare');
    await press('button', 'Done');
    await settle();
    putIn('Present for Bo', cleo.id);

    await act(() => write.arrive());

    expect(await changed()).toBeOnTheScreen();
    await waitFor(() => expect(box('Cleo')).toBeChecked());
  });

  it('does not close on a choice made on another phone right after the switch', async () => {
    await openShare('Christmas');
    await choose(ONLY_ME);
    await doneEnabled();
    const write = holdNextRead(lists, 'updateListShare');
    await press('button', 'Done');
    await settle();
    await act(async () => write.answer());
    await settle();
    list('Christmas').share = 'contacts';

    await act(() => write.arrive());

    expect(await changed()).toBeOnTheScreen();
    await waitFor(() => expect(radio(EVERYONE)).not.toBeChecked());
  });

  it('keeps a link made just before the last write', async () => {
    await openShare('Christmas');
    await choose(CHOSEN);
    await tick('Bo');
    await doneEnabled();
    const write = holdNextRead(listShares, 'addListShare');
    await press('button', 'Done');
    await settle();
    list('Christmas').share = 'link';
    mock.db.list_link_access.push({
      list_id: listId('Christmas'),
      user_id: dan.id,
      created_at: '',
    });

    await act(() => write.arrive());

    expect(await changed()).toBeOnTheScreen();
    expect(list('Christmas').share).toBe('link');
    expect(seenBy(listId('Christmas'))).toEqual(['Dan']);
  });
});

describe('a category shared with all contacts, before there is any contact', () => {
  beforeEach(() => {
    mock.db.connections.length = 0;
    mock.db.list_shares.length = 0;
    mock.db.wish_audience.length = 0;
    mock.db.lists
      .filter((l) => l.owner_id === owner.id && l.id !== listId('Christmas'))
      .forEach((l) => (l.share = 'private'));
    mock.db.wishes.filter((w) => w.audience === 'people').forEach((w) => (w.audience = 'only_me'));
  });

  it('keeps "All" from saying that only the owner sees it, also in "Share"', async () => {
    await openAs(owner, '/');

    expect(await screen.findByText('Not shared, but others can see some wishes')).toBeOnTheScreen();
    expect(screen.queryByText('Only you can see this')).toBeNull();

    await press('button', 'Share');
    await settle();

    expect(screen.getByText(/^Others can also see some wishes/)).toBeOnTheScreen();
  });
});

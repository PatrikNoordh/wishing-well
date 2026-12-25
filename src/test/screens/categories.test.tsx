// The owner's categories: making, renaming and deleting them, and which wishes are in them.
import { onlineManager } from '@tanstack/react-query';
import { act } from '@testing-library/react-native';
import { router } from 'expo-router';
import { fireEvent, screen, waitFor, within } from 'expo-router/testing-library';
import { FlatList, StyleSheet, type ScaledSize } from 'react-native';

import { ApiError } from '@/lib/api/errors';
import * as listItems from '@/lib/api/listItems';
import * as lists from '@/lib/api/lists';
import * as listShares from '@/lib/api/listShares';
import { addManyWishes, PEOPLE, SEED_CODES } from '@/lib/api/mock/seed';
import * as reservations from '@/lib/api/reservations';
import { setSessionUserId } from '@/lib/api/session';
import { mock } from '@/lib/api/mock/server';
import * as wishesApi from '@/lib/api/wishes';
import { i18n } from '@/lib/i18n';
import { saveSetting } from '@/lib/settings';

import { button, openAs, words } from '../helpers/screenQueries';
import { freshApp, listId, openApp, press, seededId } from '../helpers/setupScreens';
import { holdNextRead } from '../helpers/slowReads';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({ getPendingResultAsync: jest.fn(async () => null) }));

const { owner } = PEOPLE;

beforeAll(() => i18n.changeLanguage('en'));
beforeEach(freshApp);
afterEach(() => jest.restoreAllMocks());

const type = (label: string, value: string) =>
  fireEvent.changeText(screen.getByLabelText(label), value);
const titles = () =>
  mock.db.lists.filter((l) => l.owner_id === owner.id && !l.is_main).map((l) => l.title);
const filedIn = (category: string) =>
  mock.db.list_items
    .filter((item) => item.list_id === listId(category))
    .map((item) => mock.db.wishes.find((w) => w.id === item.wish_id)!.title)
    .sort();
const box = (name: RegExp | string) => screen.getByRole('checkbox', { name });
const tick = (name: RegExp | string) => fireEvent.press(box(name));
const gone = (name: string) =>
  waitFor(() => expect(screen.queryByRole('header', { name })).toBeNull());
const sees = (text: string) => screen.findByText(text);
const saveEnabledAs = (name: string) => waitFor(() => expect(button(name)).toBeEnabled());
const saveEnabled = () => saveEnabledAs('Save');
const doneEnabled = () => waitFor(() => expect(button('Done')).toBeEnabled());

async function openWishes(category?: string) {
  await openApp(category ? `/?category=${listId(category)}` : '/');
  await screen.findByRole('button', { name: /^Christmas$/ });
}

async function openWish(title: string) {
  await openApp(`/wish/${seededId(title)}`);
  await screen.findByRole('header', { name: title });
}

async function openPicker(title: string) {
  await openWish(title);
  await press('button', 'Categories');
  await screen.findByRole('checkbox', { name: /^Christmas/ });
}

async function openChooser(category: string) {
  await openWishes(category);
  await press('button', 'Choose wishes');
  await screen.findByRole('checkbox', { name: /^Sofa/ });
}

describe('a new category', () => {
  it('is made from the chip after the others, and shown', async () => {
    await openWishes();

    await press('button', 'New category');
    await type('Name', ' Kitchen ');
    await press('button', 'Save');

    expect(await screen.findByRole('header', { name: 'Kitchen' })).toBeOnTheScreen();
    await gone('New category');
    expect(titles()).toContain('Kitchen');
    expect(screen.getByRole('button', { name: 'Kitchen' })).toBeSelected();
  });

  it('suggests names to someone who has none, and writes nothing until "Save"', async () => {
    await openAs(PEOPLE.stranger, '/');
    await screen.findByText('Tent');
    await press('button', 'New category');

    ['Christmas', 'Birthday', 'Home decor', 'Kitchen', 'Garden'].forEach((name) =>
      expect(button(name)).toBeOnTheScreen(),
    );
    await press('button', 'Garden');

    expect(screen.getByLabelText('Name').props.value).toBe('Garden');
    expect(mock.db.lists.filter((l) => l.owner_id === PEOPLE.stranger.id)).toHaveLength(1);
  });

  it('takes no other suggestion while the name is on its way', async () => {
    await openAs(PEOPLE.stranger, '/');
    await screen.findByText('Tent');
    await press('button', 'New category');
    await press('button', 'Garden');
    await saveEnabled();
    mock.delayMs = 50;

    await press('button', 'Save');
    await press('button', 'Kitchen');

    expect(screen.getByLabelText('Name').props.value).toBe('Garden');
  });

  it('suggests nothing once there is a category', async () => {
    await openWishes();
    await press('button', 'New category');

    expect(screen.queryByRole('button', { name: 'Kitchen' })).toBeNull();
  });

  it.each([
    ['  ', 'Write a name.'],
    ['christmas', 'You already have a category with this name.'],
  ])('refuses the name %j', async (name, problem) => {
    await openWishes();
    await press('button', 'New category');
    const before = titles();

    await type('Name', name);
    await press('button', 'Save');

    expect(screen.getByText(problem)).toBeOnTheScreen();
    expect(titles()).toEqual(before);
  });

  it('is made once by two presses', async () => {
    await openWishes();
    await press('button', 'New category');
    await type('Name', 'Kitchen');
    mock.delayMs = 50;

    const save = button('Save');
    await fireEvent.press(save);
    await fireEvent.press(save);

    await screen.findByRole('header', { name: 'Kitchen' });
    expect(titles().filter((title) => title === 'Kitchen')).toHaveLength(1);
  });

  it('is made once by two presses of the keyboard’s "done" before anything is drawn', async () => {
    await openWishes();
    await press('button', 'New category');
    await type('Name', 'Kitchen');
    const { onSubmitEditing } = screen.getByLabelText('Name').props;

    await act(() => {
      onSubmitEditing();
      onSubmitEditing();
    });

    await screen.findByRole('header', { name: 'Kitchen' });
    expect(titles().filter((title) => title === 'Kitchen')).toHaveLength(1);
  });

  // The category is made, the answer never comes, and neither may what is read next.
  it.each([
    ['is read again at once', false],
    ['cannot be read again', true],
  ])('is never made twice by a retry, when the list %s', async (_name, unreadable) => {
    await openWishes();
    await press('button', 'New category');
    await type('Name', 'Kitchen');
    await saveEnabled();
    const real = lists.createList;
    let read: jest.SpyInstance | undefined;
    jest.spyOn(lists, 'createList').mockImplementationOnce(async (title) => {
      await real(title);
      if (unreadable) read = jest.spyOn(lists, 'fetchLists').mockRejectedValue(new Error('boom'));
      throw new ApiError('network');
    });
    await press('button', 'Save');
    await sees('No network. Check the connection and try again.');
    read?.mockRestore();

    await saveEnabled();
    await press('button', 'Save');
    await act(() => jest.advanceTimersByTimeAsync(1000));

    expect(titles().filter((title) => title === 'Kitchen')).toHaveLength(1);
  });

  it('waits for the names to be read before "Save"', async () => {
    await openWishes();
    mock.delayMs = 50;

    await press('button', 'New category');

    expect(button('Save')).toBeDisabled();
    await saveEnabled();
  });

  it('is not made once the session is over', async () => {
    await openWishes();
    await press('button', 'New category');
    await type('Name', 'Kitchen');
    await saveEnabled();
    const create = jest.spyOn(lists, 'createList');
    mock.delayMs = 50;

    await press('button', 'Save');
    await press('button', 'Close');
    await act(() => router.navigate('/me'));
    await press('button', 'Log out');
    await act(() => jest.advanceTimersByTimeAsync(1000));

    expect(create).not.toHaveBeenCalled();
  });

  it('takes no typing while it is on its way, and keeps it after a failure', async () => {
    await openWishes();
    await press('button', 'New category');
    await type('Name', 'Kitchen');
    mock.network = 'offline';
    mock.delayMs = 50;

    await press('button', 'Save');
    expect(screen.getByLabelText('Name').props.editable).toBe(false);

    expect(await sees('No network. Check the connection and try again.')).toBeOnTheScreen();
    expect(screen.getByLabelText('Name').props).toMatchObject({ value: 'Kitchen', editable: true });
  });

  it('tells of a failure after its sheet is closed', async () => {
    await openWishes();
    await press('button', 'New category');
    await type('Name', 'Kitchen');
    mock.network = 'offline';
    mock.delayMs = 50;

    await press('button', 'Save');
    await press('button', 'Close');

    expect(await sees('“Kitchen” could not be saved.')).toBeOnTheScreen();
  });

  it('jumps nowhere when its sheet is closed before the answer', async () => {
    await openWishes();
    await press('button', 'New category');
    await type('Name', 'Kitchen');
    mock.delayMs = 50;
    await press('button', 'Save');
    await press('button', 'Close');

    await screen.findByRole('button', { name: 'Kitchen' });

    expect(screen.getByRole('header', { name: 'All' })).toBeOnTheScreen();
  });
});

describe('a write to the lists that is on its way', () => {
  const startCreating = async () => {
    await openWishes();
    await press('button', 'New category');
    await type('Name', 'Kitchen');
    await saveEnabled();
    mock.delayMs = 50;
    await press('button', 'Save');
    await press('button', 'Close');
    await press('button', 'New category');
  };

  // Only the write is slow: what the second sheet reads arrives at once.
  const writeAndReopen = async () => {
    await openWishes();
    await press('button', 'New category');
    await type('Name', 'Kitchen');
    const write = holdNextRead(lists, 'createList');
    await press('button', 'Save');
    await press('button', 'Close');
    await press('button', 'New category');
    await type('Name', 'Kitchen');
    await act(() => jest.advanceTimersByTimeAsync(1000));
    return write;
  };

  it('holds the next name until the names are settled', async () => {
    const write = await writeAndReopen();

    expect(button('Save')).toBeDisabled();
    expect(screen.getByText('Checking who can see this…')).toBeOnTheScreen();
    await act(() => write.arrive());
  });

  it('holds the keyboard’s "done" too', async () => {
    const write = await writeAndReopen();

    await fireEvent(screen.getByLabelText('Name'), 'submitEditing');
    await act(() => jest.advanceTimersByTimeAsync(1000));

    expect(write.calls()).toBe(1);
    await act(() => write.arrive());
  });

  it('closes no sheet but its own when it is answered', async () => {
    await startCreating();

    await screen.findByRole('button', { name: 'Kitchen' });

    expect(screen.getByRole('header', { name: 'New category' })).toBeOnTheScreen();
  });

  it('makes the labels say "Checking…" while a category is deleted', async () => {
    await openWishes('Home decor');
    await screen.findByRole('button', { name: /^Reading lamp.*Everyone$/ });
    await press('button', 'Options for Home decor');
    await press('button', 'Delete category');
    mock.delayMs = 50;

    await press('button', 'Delete');

    expect(button(/^Reading lamp.*Checking…$/)).toBeOnTheScreen();
  });
});

describe('a category’s menu', () => {
  it.each([
    ['a long press on its chip', async () => fireEvent(button('Home decor'), 'longPress')],
    [
      'the button beside its name',
      async () => {
        await press('button', 'Home decor');
        await press('button', 'Options for Home decor');
      },
    ],
  ])('opens by %s', async (_name, open) => {
    await openWishes();

    await open();

    expect(button('Rename')).toBeOnTheScreen();
    expect(button('Delete category')).toBeOnTheScreen();
  });

  it('renames the category', async () => {
    await openWishes('Home decor');
    await press('button', 'Options for Home decor');
    await press('button', 'Rename');
    expect(screen.getByLabelText('Name').props.value).toBe('Home decor');

    await type('Name', 'Living room');
    await press('button', 'Save');

    expect(await screen.findByRole('header', { name: 'Living room' })).toBeOnTheScreen();
    expect(titles()).not.toContain('Home decor');
  });

  // The new name is written and the answer is lost: the old one, typed again, has to be too.
  it.each([
    ['the names are read again', false],
    ['they cannot be read', true],
  ])('renames back after a lost answer, when %s', async (_name, unreadable) => {
    await openWishes('Christmas');
    await press('button', 'Options for Christmas');
    await press('button', 'Rename');
    await type('Name', 'Yule');
    await saveEnabled();
    const real = lists.renameList;
    let read: jest.SpyInstance | undefined;
    jest.spyOn(lists, 'renameList').mockImplementationOnce(async (id, title) => {
      await real(id, title);
      if (unreadable) read = jest.spyOn(lists, 'fetchLists').mockRejectedValue(new Error('boom'));
      throw new ApiError('network');
    });
    await press('button', 'Save');
    await sees('No network. Check the connection and try again.');

    await type('Name', 'Christmas');
    await saveEnabled();
    await press('button', 'Save');
    read?.mockRestore();
    await act(() => jest.advanceTimersByTimeAsync(1000));

    expect(titles()).toContain('Christmas');
    expect(titles()).not.toContain('Yule');
  });

  it('writes nothing when the name is left as it was', async () => {
    const write = jest.spyOn(lists, 'renameList');
    await openWishes('Home decor');
    await press('button', 'Options for Home decor');
    await press('button', 'Rename');
    await saveEnabled();

    await press('button', 'Save');

    await gone('Rename “Home decor”');
    expect(write).not.toHaveBeenCalled();
  });

  it('asks before deleting, and keeps the wishes in "All"', async () => {
    const wishes = mock.db.wishes.length;
    await openWishes('Home decor');
    await press('button', 'Options for Home decor');
    await press('button', 'Delete category');
    expect(screen.getByRole('header', { name: 'Delete “Home decor”?' })).toBeOnTheScreen();
    // The sharing is read again first.
    expect(await sees('The category is removed. Its wishes stay in All.')).toBeOnTheScreen();
    await press('button', 'Cancel');
    expect(titles()).toContain('Home decor');

    await press('button', 'Options for Home decor');
    await press('button', 'Delete category');
    await press('button', 'Delete');

    expect(await screen.findByRole('header', { name: 'All' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Home decor' })).toBeNull();
    expect(screen.getByText('Ceramic vase')).toBeOnTheScreen();
    expect(titles()).not.toContain('Home decor');
    expect(mock.db.wishes).toHaveLength(wishes);
  });

  it('says that a shared link stops working', async () => {
    await openWishes('Birthday');
    await press('button', 'Options for Birthday');
    await press('button', 'Delete category');

    expect(
      await sees('The category is removed and its link stops working. Its wishes stay in All.'),
    ).toBeOnTheScreen();
  });

  it('tells when deleting fails', async () => {
    await openWishes('Home decor');
    await press('button', 'Options for Home decor');
    await press('button', 'Delete category');
    mock.network = 'offline';

    await press('button', 'Delete');

    expect(await sees('“Home decor” could not be deleted.')).toBeOnTheScreen();
    expect(titles()).toContain('Home decor');
  });
});

describe('the categories of a wish', () => {
  it('are changed on "Done", and only what was changed is written', async () => {
    const add = jest.spyOn(listItems, 'addListItem');
    const remove = jest.spyOn(listItems, 'removeListItem');
    await openPicker('Reading lamp');
    expect(box(/^Christmas/)).toBeChecked();
    expect(box(/^Present for Bo/)).not.toBeChecked();

    await tick(/^Christmas/);
    await tick(/^Present for Bo/);
    expect(add).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
    await doneEnabled();
    await press('button', 'Done');

    expect(await sees('Categories: Home decor, Present for Bo')).toBeOnTheScreen();
    await gone('Categories for “Reading lamp”');
    expect(add).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('stay as they were when the sheet is closed', async () => {
    await openPicker('Reading lamp');
    await tick(/^Christmas/);

    await press('button', 'Close');

    expect(filedIn('Christmas')).toContain('Reading lamp');
    await press('button', 'Categories');
    expect(box(/^Christmas/)).toBeChecked();
  });

  it('say who will see the wish before it goes into a shared one', async () => {
    await openPicker('Sofa');
    expect(await sees('After “Done”, only you can see it.')).toBeOnTheScreen();

    await tick(/^Home decor/);
    expect(screen.getByText('After “Done”, Cleo can see it.')).toBeOnTheScreen();
    await tick(/^Christmas/);
    expect(screen.getByText('After “Done”, all your contacts can see it.')).toBeOnTheScreen();
    await tick(/^Birthday/);
    expect(
      screen.getByText('After “Done”, all your contacts and anyone with the link can see it.'),
    ).toBeOnTheScreen();
  });

  it('name the contacts beside the link, also for a wish already shared by link', async () => {
    await openPicker('Coffee grinder');
    expect(await sees('After “Done”, anyone with the link can see it.')).toBeOnTheScreen();

    await tick(/^Home decor/);
    expect(
      screen.getByText('After “Done”, Cleo and anyone with the link can see it.'),
    ).toBeOnTheScreen();
    await tick(/^Christmas/);
    expect(
      screen.getByText('After “Done”, all your contacts and anyone with the link can see it.'),
    ).toBeOnTheScreen();

    await doneEnabled();
    await press('button', 'Done');
    await gone('Categories for “Coffee grinder”');
    expect(await screen.findByText('Link + everyone')).toBeOnTheScreen();
    expect(
      screen.getByLabelText('Who can see this: all your contacts and anyone with the link'),
    ).toBeOnTheScreen();
  });

  it('name the chosen people beside the link on the card', async () => {
    mock.db.list_items.push({
      list_id: listId('Home decor'),
      wish_id: seededId('Coffee grinder'),
      created_at: '',
    });
    await openWishes();

    expect(
      await screen.findByRole('button', {
        name: /^Coffee grinder.*Who can see this: Cleo and anyone with the link$/,
      }),
    ).toBeOnTheScreen();
    expect(words()).toContain('Link + Cleo');
  });

  it('claim no own choice while the wish is not read', async () => {
    jest.spyOn(listShares, 'fetchMyListShares').mockRejectedValue(new Error('boom'));
    await openPicker('Journal');

    expect(await sees('Who will see it after “Done” is not known right now.')).toBeOnTheScreen();
    expect(words()).not.toContain('This wish has its own choice');
  });

  it('say that a wish’s own choice stays', async () => {
    await openPicker('Journal');
    await doneEnabled();
    await tick(/^Birthday/);

    expect(
      screen.getByText('This wish has its own choice, so categories do not change who sees it.'),
    ).toBeOnTheScreen();
  });

  it('hold "Done" while who would see the wish is not known', async () => {
    jest.spyOn(listShares, 'fetchMyListShares').mockRejectedValue(new Error('boom'));
    await openPicker('Sofa');

    await tick(/^Christmas/);

    expect(await sees('Who will see it after “Done” is not known right now.')).toBeOnTheScreen();
    expect(button('Done')).toBeDisabled();
  });

  it('are locked while they are saved, and saved once by two presses', async () => {
    const add = jest.spyOn(listItems, 'addListItem');
    await openPicker('Sofa');
    await tick(/^Christmas/);
    await doneEnabled();
    mock.delayMs = 50;

    const done = button('Done');
    await fireEvent.press(done);
    await fireEvent.press(done);
    await tick(/^Birthday/);
    expect(box(/^Birthday/)).not.toBeChecked();

    await gone('Categories for “Sofa”');
    expect(add).toHaveBeenCalledTimes(1);
    expect(filedIn('Birthday')).toEqual(['Coffee grinder']);
  });

  it('take away first, and say so when saving stops half way', async () => {
    await openPicker('Reading lamp');
    await tick(/^Christmas/);
    await tick(/^Birthday/);
    await doneEnabled();
    jest.spyOn(listItems, 'addListItem').mockRejectedValueOnce(new Error('boom'));

    await press('button', 'Done');

    expect(
      await screen.findByText(/^The categories of “Reading lamp” could not all be saved\./),
    ).toBeOnTheScreen();
    expect(filedIn('Christmas')).not.toContain('Reading lamp');
    expect(filedIn('Birthday')).not.toContain('Reading lamp');
    expect(box(/^Birthday/)).toBeChecked();

    await doneEnabled();
    await press('button', 'Done');
    await gone('Categories for “Reading lamp”');
    expect(filedIn('Birthday')).toContain('Reading lamp');
  });

  it('tell of a failure after the sheet is closed', async () => {
    await openPicker('Sofa');
    await tick(/^Christmas/);
    await doneEnabled();
    mock.network = 'offline';
    mock.delayMs = 50;

    await press('button', 'Done');
    await press('button', 'Close');

    expect(await sees('The categories of “Sofa” could not all be saved.')).toBeOnTheScreen();
  });

  it('write nothing more once the session is over', async () => {
    const add = jest.spyOn(listItems, 'addListItem');
    await openPicker('Reading lamp');
    await tick(/^Christmas/);
    await tick(/^Birthday/);
    await doneEnabled();
    mock.delayMs = 50;

    await press('button', 'Done');
    await press('button', 'Close');
    await act(() => router.navigate('/me'));
    await press('button', 'Log out');
    await act(() => jest.advanceTimersByTimeAsync(1000));

    expect(add).not.toHaveBeenCalled();
  });

  it('hold "Done" while an earlier change is on its way', async () => {
    await openPicker('Sofa');
    await tick(/^Christmas/);
    await doneEnabled();
    mock.delayMs = 50;
    await press('button', 'Done');
    await press('button', 'Close');

    await press('button', 'Categories');
    await tick(/^Birthday/);

    expect(button('Done')).toBeDisabled();
  });

  it('hold "Done" for taking away too while an earlier change is on its way', async () => {
    await openPicker('Reading lamp');
    await tick(/^Christmas/);
    await doneEnabled();
    // Only the write is slow: what the next sheet reads arrives at once.
    const write = holdNextRead(listItems, 'removeListItem');
    await press('button', 'Done');
    await press('button', 'Close');

    await press('button', 'Categories');
    await tick(/^Home decor/);
    await act(() => jest.advanceTimersByTimeAsync(1000));

    expect(button('Done')).toBeDisabled();
    await act(() => write.arrive());
    await doneEnabled();
  });

  it('write nothing for a box ticked and unticked, whatever is read afterwards', async () => {
    const remove = jest.spyOn(listItems, 'removeListItem');
    await openWish('Sofa');
    const read = holdNextRead(listItems, 'fetchListItems');
    await press('button', 'Categories');
    await tick(/^Christmas/);
    await tick(/^Christmas/);
    // Meanwhile it is filed from somewhere else.
    mock.db.list_items.push({
      list_id: listId('Christmas'),
      wish_id: seededId('Sofa'),
      created_at: '',
    });

    await act(() => read.arrive());

    await waitFor(() => expect(box(/^Christmas/)).toBeChecked());
    await doneEnabled();
    await press('button', 'Done');
    await gone('Categories for “Sofa”');
    expect(remove).not.toHaveBeenCalled();
  });

  it('tell of a failure that lands under another screen', async () => {
    await openPicker('Sofa');
    await tick(/^Christmas/);
    await doneEnabled();
    mock.network = 'offline';
    mock.delayMs = 50;
    await press('button', 'Done');

    await act(() =>
      router.push({ pathname: '/l/[code]', params: { code: SEED_CODES.birthdayLink } }),
    );

    expect(await sees('The categories of “Sofa” could not all be saved.')).toBeOnTheScreen();
  });

  it('are asked and written the same for a reserved wish', async () => {
    const read = jest.spyOn(reservations, 'fetchReservations');
    const mine = jest.spyOn(reservations, 'fetchMyReservations');
    await openPicker('Cookbook');
    await tick(/^Christmas/);
    await doneEnabled();
    await press('button', 'Done');

    await gone('Categories for “Cookbook”');
    expect(filedIn('Christmas')).not.toContain('Cookbook');
    expect(words()).not.toMatch(/buying|I'll buy|Reserved:|Undo/);
    expect(read).not.toHaveBeenCalled();
    expect(mine).not.toHaveBeenCalled();
  });

  it('make the label say "Checking…" until read again', async () => {
    await openPicker('Sofa');
    await tick(/^Christmas/);
    await doneEnabled();
    mock.delayMs = 50;

    await press('button', 'Done');

    expect(screen.getByLabelText('Who can see this: Checking…')).toBeOnTheScreen();
    expect(await screen.findByLabelText('Who can see this: Everyone')).toBeOnTheScreen();
  });
});

describe('the wishes of a category', () => {
  it('are chosen from the category, and applied on "Done"', async () => {
    const add = jest.spyOn(listItems, 'addListItem');
    await openChooser('Home decor');
    expect(box(/^Ceramic vase/)).toBeChecked();

    await tick(/^Ceramic vase/);
    await tick(/^Sofa/);
    expect(add).not.toHaveBeenCalled();
    await doneEnabled();
    await press('button', 'Done');

    await gone('Wishes in “Home decor”');
    expect(filedIn('Home decor')).toEqual(['Reading lamp', 'Sofa']);
    expect(await screen.findByRole('button', { name: /^Sofa/ })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /^Ceramic vase/ })).toBeNull();
  });

  it.each([
    ['Christmas', 'After “Done”, this category lets all your contacts see the wishes you check.'],
    ['Home decor', 'After “Done”, this category lets Cleo see the wishes you check.'],
    ['Birthday', 'After “Done”, this category lets anyone with the link see the wishes you check.'],
  ])('say who will see them in %s', async (category, line) => {
    await openChooser(category);

    await waitFor(() => expect(words()).toContain(line));
    expect(words()).toContain('Has its own choice of who sees it');
  });

  it('say nothing of others for a category that is not shared', async () => {
    await openChooser('Present for Bo');
    await doneEnabled();

    expect(within(screen.getByTestId('choose-wishes-notes')).queryByText(/./)).toBeNull();
  });

  it('say that a ticked wish with its own choice keeps it', async () => {
    await openChooser('Christmas');
    await doneEnabled();
    expect(words()).toContain('Wishes with their own choice keep it.');

    await tick(/^Journal/);

    expect(words()).not.toContain('Wishes with their own choice keep it.');
  });

  it('hold "Done" while who would see them is not known', async () => {
    jest.spyOn(listShares, 'fetchMyListShares').mockRejectedValue(new Error('boom'));
    await openChooser('Home decor');

    await tick(/^Sofa/);

    expect(
      await sees('Who will see the wishes you check is not known right now.'),
    ).toBeOnTheScreen();
    expect(button('Done')).toBeDisabled();
  });

  it('hold "Done" while an earlier change is on its way', async () => {
    await openChooser('Home decor');
    await tick(/^Sofa/);
    await doneEnabled();
    // Only the write is slow: what the next sheet reads arrives at once.
    const write = holdNextRead(listItems, 'addListItem');
    await press('button', 'Done');
    await press('button', 'Close');

    await press('button', 'Choose wishes');
    await tick(/^Ceramic vase/);
    await act(() => jest.advanceTimersByTimeAsync(1000));

    expect(button('Done')).toBeDisabled();
    await act(() => write.arrive());
    await doneEnabled();
  });

  // At the largest font the line and an error may not fit: they scroll, and "Done" stays.
  it('keep the line and the error where they can be scrolled to, and "Done" outside', async () => {
    await openChooser('Home decor');
    await tick(/^Sofa/);
    await doneEnabled();
    jest.spyOn(listItems, 'addListItem').mockRejectedValueOnce(new Error('boom'));
    await press('button', 'Done');
    await screen.findByText(/^Not all wishes in “Home decor”/);
    const notes = within(screen.getByTestId('choose-wishes-notes'));

    expect(notes.getByText(/^Not all wishes in “Home decor”/)).toBeOnTheScreen();
    expect(notes.getByText(/this category lets Cleo see/)).toBeOnTheScreen();
    expect(notes.queryByRole('button', { name: 'Done' })).toBeNull();
  });

  it('say how far saving got when it stops half way', async () => {
    await openChooser('Home decor');
    await tick(/^Sofa/);
    await doneEnabled();
    jest.spyOn(listItems, 'addListItem').mockRejectedValueOnce(new Error('boom'));

    await press('button', 'Done');

    expect(
      await screen.findByText(/^Not all wishes in “Home decor” could be saved\./),
    ).toBeOnTheScreen();
    expect(
      within(screen.getByTestId('choose-wishes')).getByRole('checkbox', { name: /^Sofa/ }),
    ).toBeChecked();
  });
});

describe('something deleted on another phone while a sheet is open', () => {
  const deleteWishElsewhere = (title: string) => {
    const id = seededId(title);
    mock.db.wishes.splice(
      mock.db.wishes.findIndex((w) => w.id === id),
      1,
    );
  };
  const deleteCategoryElsewhere = (title: string) => {
    const id = listId(title);
    mock.db.lists.splice(
      mock.db.lists.findIndex((l) => l.id === id),
      1,
    );
  };
  const GONE = /A wish or category has been deleted/;

  it('lets the next "Done" file the rest of the wishes', async () => {
    await openChooser('Present for Bo');
    await tick(/^Sofa/);
    await tick(/^Cookbook/);
    await doneEnabled();
    // The newest wish is written first.
    deleteWishElsewhere('Sofa');

    await press('button', 'Done');

    expect(await screen.findByText(GONE)).toBeOnTheScreen();
    await waitFor(() => expect(screen.queryByRole('checkbox', { name: /^Sofa/ })).toBeNull());
    await doneEnabled();
    await press('button', 'Done');
    await gone('Wishes in “Present for Bo”');
    expect(filedIn('Present for Bo')).toEqual(['Cookbook', 'Wool socks']);
  });

  it('lets the next "Done" file a wish in the rest of the categories', async () => {
    await openPicker('Sofa');
    await tick(/^Christmas/);
    await tick(/^Home decor/);
    await doneEnabled();
    deleteCategoryElsewhere('Christmas');

    await press('button', 'Done');

    expect(await screen.findByText(GONE)).toBeOnTheScreen();
    await waitFor(() => expect(screen.queryByRole('checkbox', { name: /^Christmas/ })).toBeNull());
    await doneEnabled();
    await press('button', 'Done');
    await gone('Categories for “Sofa”');
    expect(filedIn('Home decor')).toContain('Sofa');
  });

  // A second try before a gone row has left the sheet would only fail again. Taking away only:
  // nothing else waits for who would see what is added.
  it.each([
    ['wishes', wishesApi, 'fetchWishes'],
    ['categories', lists, 'fetchLists'],
  ])('holds "Done" until the %s are read again', async (_what, api, name) => {
    await openChooser('Present for Bo');
    await tick(/^Wool socks/);
    await doneEnabled();
    jest.spyOn(listItems, 'removeListItem').mockRejectedValueOnce(new ApiError('network'));
    const read = holdNextRead(api, name);

    await press('button', 'Done');
    await screen.findByText(/^Not all wishes/);
    await act(() => jest.advanceTimersByTimeAsync(1000));

    expect(button('Done')).toBeDisabled();
    await act(() => read.arrive());
    await doneEnabled();
  });

  it('holds "Done" on a wish until the categories are read again', async () => {
    await openPicker('Reading lamp');
    // A removal only: nothing else waits for who would see it.
    await tick(/^Christmas/);
    await doneEnabled();
    jest.spyOn(listItems, 'removeListItem').mockRejectedValueOnce(new ApiError('network'));
    const read = holdNextRead(lists, 'fetchLists');

    await press('button', 'Done');
    await screen.findByText(/could not all be saved/);
    await act(() => jest.advanceTimersByTimeAsync(1000));

    expect(button('Done')).toBeDisabled();
    await act(() => read.arrive());
    await doneEnabled();
  });

  it('says that the category itself is gone, and offers no "Done"', async () => {
    await openChooser('Present for Bo');
    await tick(/^Sofa/);
    await doneEnabled();
    deleteCategoryElsewhere('Present for Bo');

    await press('button', 'Done');

    expect(await sees('This category has been deleted.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Done' })).toBeNull();
  });
});

describe('a wish that the screen turns to', () => {
  it('gets its own questions and sheets, not those of the one before', async () => {
    await openWish('Cookbook');
    await act(() => router.replace({ pathname: '/wish/[id]', params: { id: seededId('Sofa') } }));
    await screen.findByRole('header', { name: 'Sofa' });
    await press('button', 'Categories');

    await act(() => router.setParams({ id: seededId('Cookbook') }));

    await screen.findByRole('header', { name: 'Cookbook' });
    expect(screen.queryByRole('header', { name: /^Categories for/ })).toBeNull();
  });
});

describe('a long list', () => {
  const COUNT = 300;
  const many = () => addManyWishes(mock.db, owner.id, COUNT);

  it('draws only part of 300 wishes, and filters them by category', async () => {
    many();
    await openWishes();
    await screen.findAllByTestId('wish-cell');
    expect(screen.getAllByTestId('wish-cell').length).toBeLessThan(COUNT / 3);

    await press('button', 'Christmas');

    expect(screen.getByRole('header', { name: 'Christmas' })).toBeOnTheScreen();
    // Newest first, and every third is in "Christmas".
    expect(screen.getByText('Thing 300')).toBeOnTheScreen();
    expect(screen.queryByText('Thing 299')).toBeNull();
  });

  it('draws only part of them when choosing wishes for a category', async () => {
    many();
    await openWishes('Christmas');
    await press('button', 'Choose wishes');

    await screen.findAllByRole('checkbox');

    expect(screen.getAllByRole('checkbox').length).toBeLessThan(COUNT / 3);
  });
});

describe('a name another language or another phone has', () => {
  // The app's own setting: it would change the language back to the phone's otherwise.
  afterEach(async () => {
    saveSetting('language', 'phone');
    await i18n.changeLanguage('en');
  });

  it.each([
    ['en', 'sv'],
    ['sv', 'en'],
  ] as const)(
    'refuses, with the app in %s, what "All" is called in %s',
    async (language, other) => {
      saveSetting('language', language);
      await i18n.changeLanguage(language);
      const name = i18n.getFixedT(other)('wishes.main');
      await openApp('/');
      await screen.findByRole('button', { name: /^Christmas$/ });
      await press('button', i18n.t('category.new'));

      await type(i18n.t('category.nameLabel'), name);
      await saveEnabledAs(i18n.t('wishForm.save'));
      await press('button', i18n.t('wishForm.save'));
      await act(() => jest.advanceTimersByTimeAsync(1000));

      expect(screen.getByText(i18n.t('category.name.taken'))).toBeOnTheScreen();
      expect(titles()).not.toContain(name);
    },
  );

  const startRename = async (to: string) => {
    await openWishes('Birthday');
    await press('button', 'Options for Birthday');
    await press('button', 'Rename');
    await saveEnabled();
    await type('Name', to);
  };

  it('renames a category to its own name in other letters', async () => {
    await startRename('BIRTHDAY');

    await press('button', 'Save');
    await gone('Rename “Birthday”');

    expect(titles()).toContain('BIRTHDAY');
  });

  // The mock would let this one through: the same person, in a session that did not ask.
  it('renames nothing once the same person has logged out and in again', async () => {
    await startRename('Kitchen');
    const read = holdNextRead(lists, 'fetchLists');
    await press('button', 'Save');
    setSessionUserId(null);
    setSessionUserId(owner.id);

    await act(async () => read.arrive());
    await act(() => jest.advanceTimersByTimeAsync(1000));

    expect(titles()).toContain('Birthday');
    expect(titles()).not.toContain('Kitchen');
  });

  it('refuses a rename to what another phone has just taken', async () => {
    await openWishes('Birthday');
    await press('button', 'Options for Birthday');
    await press('button', 'Rename');
    await saveEnabled();
    await lists.createList('Kitchen');

    await type('Name', 'kitchen');
    await press('button', 'Save');

    expect(await sees('You already have a category with this name.')).toBeOnTheScreen();
    expect(screen.queryByRole('alert', { name: /went wrong/ })).toBeNull();
    expect(screen.queryByText('Something went wrong. Try again.')).toBeNull();
    expect(titles()).toContain('Birthday');
    expect(titles().filter((title) => title?.toLowerCase() === 'kitchen')).toEqual(['Kitchen']);

    await type('Name', 'Garden');
    await saveEnabled();
    await press('button', 'Save');
    await gone('Rename “Birthday”');
    expect(titles()).toContain('Garden');
  });
});

const dimensions = jest.requireActual<{ default: () => ScaledSize }>(
  'react-native/Libraries/Utilities/useWindowDimensions',
);

it('says how to get a first wish when there is none to choose', async () => {
  mock.db.wishes = mock.db.wishes.filter((wish) => wish.owner_id !== owner.id);
  mock.db.list_items = [];
  await openWishes('Christmas');

  await press('button', 'Choose wishes');

  expect(
    await screen.findByText('No wishes yet. Close this and press “Snap something”.'),
  ).toBeOnTheScreen();
  await press('button', 'Close');
  expect(await screen.findByRole('button', { name: 'Snap something' })).toBeOnTheScreen();
});

describe('"Choose wishes" and the text above "Done"', () => {
  // Layout cannot be measured here: what is pinned down is what may be squeezed, and where the
  // text is.
  const narrowWindow = (fontScale: number) =>
    jest
      .spyOn(dimensions, 'default')
      .mockReturnValue({ width: 360, height: 640, scale: 2, fontScale });
  const inRows = () =>
    within(screen.getByTestId('choose-wishes-rows')).queryByTestId('choose-wishes-notes');

  it('keeps the text its own size under the wishes', async () => {
    narrowWindow(1);
    await openChooser('Christmas');

    expect(inRows()).toBeNull();
    const notes = screen.getByTestId('choose-wishes-notes');
    expect(StyleSheet.flatten(notes.props.style).flexShrink).toBe(0);
  });

  // An error and the text together may be too tall to lie under the wishes.
  it('puts both over the wishes after a failure, also at the normal font', async () => {
    narrowWindow(1);
    jest.spyOn(listItems, 'addListItem').mockRejectedValueOnce(new Error('boom'));
    await openChooser('Home decor');
    await tick(/^Sofa/);
    await doneEnabled();

    await press('button', 'Done');

    await screen.findByText(/^Not all wishes in “Home decor”/);
    expect(inRows()).not.toBeNull();
  });

  // Over the wishes, what is new may be above what is in sight.
  it('scrolls up to a read that fails while the sheet is open', async () => {
    narrowWindow(1);
    const scroll = jest.spyOn(FlatList.prototype, 'scrollToOffset');
    await openChooser('Home decor');
    await tick(/^Sofa/);
    await doneEnabled();
    expect(scroll).not.toHaveBeenCalled();

    jest.spyOn(lists, 'fetchLists').mockRejectedValue(new Error('boom'));
    await act(async () => {
      onlineManager.setOnline(false);
      onlineManager.setOnline(true);
    });

    await act(() => jest.advanceTimersByTimeAsync(1000));
    const notes = within(screen.getByTestId('choose-wishes-notes'));
    expect(notes.getByText('Something went wrong. Try again.')).toBeOnTheScreen();
    expect(inRows()).not.toBeNull();
    expect(scroll).toHaveBeenCalledWith({ offset: 0 });
  });

  it('scrolls up to a save that fails', async () => {
    narrowWindow(2);
    const scroll = jest.spyOn(FlatList.prototype, 'scrollToOffset');
    jest.spyOn(listItems, 'addListItem').mockRejectedValueOnce(new Error('boom'));
    await openChooser('Home decor');
    await tick(/^Sofa/);
    await doneEnabled();
    expect(scroll).not.toHaveBeenCalled();

    await press('button', 'Done');

    await screen.findByText(/^Not all wishes in “Home decor”/);
    expect(scroll).toHaveBeenCalledWith({ offset: 0 });
  });

  it('puts the text over the wishes at a large font, to scroll with them', async () => {
    narrowWindow(2);
    await openChooser('Christmas');

    expect(
      await within(inRows()!).findByText(/this category lets all your contacts see/),
    ).toBeOnTheScreen();
    expect(button('Done')).toBeOnTheScreen();
  });
});

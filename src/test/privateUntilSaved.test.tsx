// A new wish is only the owner's until its form is saved, whatever its lists say.
import * as ImagePicker from 'expo-image-picker';
import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { Platform } from 'react-native';

import * as connections from '@/lib/api/connections';
import { ApiError } from '@/lib/api/errors';
import { fetchListItems } from '@/lib/api/listItems';
import { PEOPLE } from '@/lib/api/mock/seed';
import { mock } from '@/lib/api/mock/server';
import * as photos from '@/lib/api/photos';
import * as wishes from '@/lib/api/wishes';
import { i18n } from '@/lib/i18n';

import { freshApp, listId, openApp, press } from './setupScreens';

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

const { owner, contact, otherContact } = PEOPLE;
const newWish = () => mock.db.wishes.at(-1)!;
const form = () => screen.findByText('Saved. What is it?');

/** What a contact is given of the wish just added: the row, its place in a list and its photo. */
async function seenBy(person: { id: string }) {
  const { id, image_path } = newWish();
  mock.userId = person.id;
  try {
    const wish = (await wishes.fetchWishes(owner.id)).find((w) => w.id === id);
    const items = (await fetchListItems(owner.id)).filter((item) => item.wish_id === id);
    const photo = image_path === null ? null : await photos.fetchPhotoUrl(image_path);
    return { title: wish?.title ?? null, items: items.length, photo };
  } finally {
    mock.userId = owner.id;
  }
}

const NOTHING = { title: null, items: 0, photo: null };

async function save(title = 'Kite') {
  await fireEvent.changeText(screen.getByLabelText('Title'), title);
  await press('button', 'Save');
}

const share = (title: string | null, mode: 'contacts' | 'private' | 'link') =>
  (mock.db.lists.find((l) => l.owner_id === owner.id && l.title === title)!.share = mode);

describe('a new wish', () => {
  beforeAll(() => i18n.changeLanguage('en'));
  beforeEach(freshApp);
  afterEach(() => jest.restoreAllMocks());

  it.each([
    ['a shared category', otherContact, () => `/add?category=${listId('Christmas')}`, 1],
    ['a shared "All"', contact, () => (share(null, 'contacts'), '/add'), 0],
  ])('under %s is hidden until the form is saved', async (_case, person, url, items) => {
    const written = jest.spyOn(wishes, 'updateWish');
    await openApp(url());
    await form();

    expect(await seenBy(person)).toEqual(NOTHING);
    expect(await screen.findByText('Only you can see it now.')).toBeOnTheScreen();
    expect(
      await screen.findByText('When you save, all your contacts will see it.'),
    ).toBeOnTheScreen();

    written.mockClear();
    await save();

    await waitFor(() => expect(newWish().audience).toBe('lists'));
    expect(written.mock.calls).toEqual([
      [newWish().id, { title: 'Kite', note: null, audience: 'lists' }],
    ]);
    expect(await seenBy(person)).toEqual({ title: 'Kite', items, photo: 'file:///small.jpg' });
  });

  it('stays "Only me" when the form is left', async () => {
    share(null, 'contacts');
    await openApp('/add');
    await form();

    await press('button', 'Back');

    expect(newWish().audience).toBe('only_me');
    expect(await seenBy(contact)).toEqual(NOTHING);
    expect(await screen.findByRole('button', { name: /^New wish, .*Only me$/ })).toBeOnTheScreen();
  });

  it('follows the same rule when the photo was recovered', async () => {
    share(null, 'contacts');
    Platform.OS = 'android';
    try {
      jest.mocked(ImagePicker.getPendingResultAsync).mockResolvedValueOnce({
        canceled: false,
        assets: [{ uri: 'file:///camera.jpg', width: 1, height: 1 }],
      });
      await openApp();
      await form();

      expect(newWish().audience).toBe('only_me');
      expect(await seenBy(contact)).toEqual(NOTHING);
    } finally {
      Platform.OS = 'ios';
    }
  });

  it.each([
    ['private', 'It stays private when you save, because its lists are not shared.'],
    ['link', 'When you save, anyone with the link will see it.'],
  ] as const)('says before saving what a %s list means', async (mode, line) => {
    share('Christmas', mode);
    await openApp(`/add?category=${listId('Christmas')}`);
    await form();

    expect(await screen.findByText(line)).toBeOnTheScreen();
  });

  it('names the chosen people who will see it', async () => {
    await openApp(`/add?category=${listId('Home decor')}`);
    await form();

    expect(await screen.findByText('When you save, Cleo will see it.')).toBeOnTheScreen();
  });

  it('does not say who will see it when that is not known', async () => {
    jest.spyOn(connections, 'fetchContacts').mockRejectedValue(new ApiError('network'));
    await openApp('/add');
    await form();

    expect(
      await screen.findByText('Who will see it when you save is not known right now.'),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/will see it\.$|stays private|Only you can see it now/)).toBeNull();
  });

  it('stays "Only me" when saving fails, and can be saved again', async () => {
    share(null, 'contacts');
    await openApp('/add');
    await form();
    mock.network = 'failing';

    await save();
    expect(await screen.findAllByText('Something went wrong. Try again.')).not.toHaveLength(0);
    expect(newWish()).toMatchObject({ title: 'New wish', audience: 'only_me' });

    mock.network = 'online';
    await press('button', 'Save');

    await waitFor(() => expect(newWish()).toMatchObject({ title: 'Kite', audience: 'lists' }));
  });

  it('is not called private when the answer to a save was lost', async () => {
    share(null, 'contacts');
    await openApp('/add');
    await form();
    await screen.findByText('Only you can see it now.');
    const write = wishes.updateWish;
    jest.spyOn(wishes, 'updateWish').mockImplementationOnce(async (id, changes) => {
      await write(id, changes);
      throw new ApiError('network');
    });

    await save();

    expect(await screen.findByLabelText('Who can see this: Everyone')).toBeOnTheScreen();
    expect(screen.queryByText(/Only you can see it now|you save|will see it\./)).toBeNull();
  });

  it('is not called private on the grid while its save is on the way', async () => {
    await openApp();
    await press('button', 'Add a wish');
    await form();
    await screen.findByText('Only you can see it now.');
    jest.spyOn(wishes, 'updateWish').mockReturnValue(new Promise(() => {}));

    await save();
    await press('button', 'Back');

    expect(
      await screen.findByRole('button', { name: /^New wish, .*Checking…$/ }),
    ).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /Only me$/ })).toBeNull();
  });
});

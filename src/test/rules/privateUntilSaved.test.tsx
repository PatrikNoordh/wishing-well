// A new wish is only the owner's until its form is saved, whatever its lists say.
import { onlineManager, type QueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { act, fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { Platform } from 'react-native';

import * as connections from '@/lib/api/connections';
import { markChosen } from '@/lib/chosenWishes';
import { ApiError } from '@/lib/api/errors';
import * as listItems from '@/lib/api/listItems';
import { PEOPLE } from '@/lib/api/mock/seed';
import { mock } from '@/lib/api/mock/server';
import * as photos from '@/lib/api/photos';
import * as wishAudience from '@/lib/api/wishAudience';
import * as wishes from '@/lib/api/wishes';
import { i18n } from '@/lib/i18n';

import { freshApp, listId, openApp, press, pressSave } from '../helpers/setupScreens';
import { holdNextRead } from '../helpers/slowReads';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(async () => ({ granted: true })),
  launchCameraAsync: jest.fn(async () => ({
    canceled: false,
    assets: [{ uri: 'file:///camera.jpg' }],
  })),
  launchImageLibraryAsync: jest.fn(async () => ({
    canceled: false,
    assets: [{ uri: 'file:///gallery.jpg' }],
  })),
  getPendingResultAsync: jest.fn(async () => null),
}));
jest.mock('@/lib/preparePhoto', () => ({ preparePhoto: async () => 'file:///small.jpg' }));

// The mock from setup.ts, so the client the app makes can be kept.
const queryClients = jest.requireMock<{ createQueryClient: () => QueryClient }>(
  '@/lib/queryClient',
);
let client: QueryClient;
const reread = () => act(() => void client.invalidateQueries());

const never = () => new Promise<never>(() => {});
const saveButton = () => screen.getByRole('button', { name: 'Save' });
const UNKNOWN = 'Who will see it when you save is not known right now.';

const { owner, contact, otherContact } = PEOPLE;
const newWish = () => mock.db.wishes.at(-1)!;
const form = () => screen.findByText('Saved. What is it?');
const shownPhotos = () =>
  screen.container.queryAll(({ type }) => type === 'Image').map(({ props }) => props.source.uri);

/** What a contact is given of the wish just added: the row, its place in a list and its photo. */
async function seenBy(person: { id: string }) {
  const { id, image_path } = newWish();
  mock.userId = person.id;
  try {
    const wish = (await wishes.fetchWishes(owner.id)).find((w) => w.id === id);
    const items = (await listItems.fetchListItems(owner.id)).filter((item) => item.wish_id === id);
    const photo = image_path === null ? null : await photos.fetchPhotoUrl(image_path);
    return { title: wish?.title ?? null, items: items.length, photo };
  } finally {
    mock.userId = owner.id;
  }
}

// What the form's other fields write when nothing is typed in them.
const EMPTY = { note: null, url: null, price: null, currency: null, store_name: null };

const NOTHING = { title: null, items: 0, photo: null };

async function save(title = 'Kite') {
  await fireEvent.changeText(screen.getByLabelText('Title'), title);
  await pressSave();
}

const share = (title: string | null, mode: 'contacts' | 'private' | 'link') =>
  (mock.db.lists.find((l) => l.owner_id === owner.id && l.title === title)!.share = mode);

describe('a new wish', () => {
  beforeAll(() => i18n.changeLanguage('en'));
  beforeEach(() => {
    freshApp();
    const create = queryClients.createQueryClient;
    jest.spyOn(queryClients, 'createQueryClient').mockImplementation(() => {
      client = create();
      return client;
    });
  });
  afterEach(() => {
    jest.restoreAllMocks();
    onlineManager.setOnline(true);
  });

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
    const openedAt = newWish().updated_at;
    await save();

    await waitFor(() => expect(newWish().audience).toBe('lists'));
    expect(written.mock.calls).toEqual([
      [
        newWish().id,
        { title: 'Kite', ...EMPTY, audience: 'lists' },
        { audience: 'only_me', updated_at: openedAt },
      ],
    ]);
    expect(await seenBy(person)).toEqual({ title: 'Kite', items, photo: 'file:///small.jpg' });
  });

  it('shows the photo from the phone, also while its wish is read', async () => {
    const { fetchWish } = wishes;
    let answer = () => {};
    const read = jest.spyOn(wishes, 'fetchWish').mockImplementation(async (id) => {
      await new Promise<void>((resolve) => (answer = resolve));
      return fetchWish(id);
    });
    const url = jest.spyOn(photos, 'fetchPhotoUrl').mockImplementation(never);
    await openApp('/add');

    await waitFor(() => expect(read).toHaveBeenCalled());
    expect(await screen.findByRole('progressbar', { name: 'Loading' })).toBeOnTheScreen();
    expect(shownPhotos()).toEqual(['file:///camera.jpg']);

    await act(async () => answer());
    await form();
    expect(shownPhotos()).toEqual(['file:///camera.jpg']);
    expect(url).not.toHaveBeenCalled();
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
    await screen.findByText('Only you can see it now.');
    mock.network = 'failing';

    await save();
    expect(await screen.findAllByText('Something went wrong. Try again.')).not.toHaveLength(0);
    expect(newWish()).toMatchObject({ title: 'New wish', audience: 'only_me' });

    mock.network = 'online';
    expect(saveButton()).toBeDisabled();
    // The failed save also left who would see it unknown.
    await press('button', 'Try again');
    await pressSave();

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

  it.each(['click', 'the keyboard'])('is not saved by %s before it is known', async (how) => {
    jest.spyOn(connections, 'fetchContacts').mockImplementation(never);
    const written = jest.spyOn(wishes, 'updateWish');
    await openApp('/add');
    await form();
    written.mockClear();
    await fireEvent.changeText(screen.getByLabelText('Title'), 'Kite');

    expect(await screen.findByText('Checking who will see it when you save…')).toBeOnTheScreen();
    expect(saveButton()).toBeDisabled();
    if (how === 'click') await press('button', 'Save');
    else await fireEvent(screen.getByLabelText('Title'), 'submitEditing');

    expect(written).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    // The name is typed and not saved, so leaving asks first.
    await press('button', 'Back');
    await press('button', 'Discard');
    expect(await screen.findByRole('button', { name: 'Add a wish' })).toBeOnTheScreen();
    expect(newWish().audience).toBe('only_me');
  });

  it('can be tried again when who will see it is not known, keeping what was typed', async () => {
    const real = connections.fetchContacts;
    const contacts = jest
      .spyOn(connections, 'fetchContacts')
      .mockRejectedValue(new ApiError('network'));
    await openApp('/add');
    await form();
    await fireEvent.changeText(screen.getByLabelText('Title'), 'Kite');
    expect(await screen.findByText(UNKNOWN)).toBeOnTheScreen();
    expect(saveButton()).toBeDisabled();
    contacts.mockImplementation(real);

    await press('button', 'Try again');
    await pressSave();

    await waitFor(() => expect(newWish()).toMatchObject({ title: 'Kite', audience: 'lists' }));
  });

  it('offers "Try again" when a read is held back without an error', async () => {
    await openApp('/add');
    await form();
    await screen.findByText('Only you can see it now.');
    await act(() => onlineManager.setOnline(false));
    await reread();

    expect(await screen.findByText(UNKNOWN)).toBeOnTheScreen();
    expect(saveButton()).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeEnabled();
  });

  it('keeps the people the owner has chosen meanwhile', async () => {
    share(null, 'contacts');
    const written = jest.spyOn(wishes, 'updateWish');
    // Spied on before the screen holds on to the function.
    const contacts = jest.spyOn(connections, 'fetchContacts');
    await openApp('/add');
    await form();
    await screen.findByText('Only you can see it now.');
    written.mockClear();
    newWish().audience = 'people';
    mock.db.wish_audience.push({ wish_id: newWish().id, person_id: contact.id });
    await reread();
    await screen.findByLabelText(`Who can see this: ${contact.name}`);
    // Saving shares nothing here, so it does not wait to know who.
    contacts.mockRejectedValue(new ApiError('network'));
    await reread();
    await screen.findByLabelText('Who can see this: Not known');

    await save();

    await waitFor(() => expect(newWish().title).toBe('Kite'));
    expect(written.mock.calls).toEqual([[newWish().id, { title: 'Kite', ...EMPTY }]]);
    expect(newWish().audience).toBe('people');
  });

  describe('whose owner has chosen who sees it', () => {
    const radio = (name: RegExp) => screen.getByRole('radio', { name });
    const STAYS = 'Saving does not change who can see it.';
    const read = () =>
      waitFor(() =>
        expect(screen.getAllByRole('radio').some((r) => r.props.accessibilityState.checked)).toBe(
          true,
        ),
      );

    /** The form of a new wish under a shared "All", with "Who can see this?" open over it. */
    async function openSheet() {
      share(null, 'contacts');
      await openApp('/add');
      await form();
      await fireEvent.press(await screen.findByLabelText('Who can see this: Only me'));
      await read();
    }

    async function done() {
      await waitFor(() => expect(screen.getByRole('button', { name: 'Done' })).toBeEnabled());
      await press('button', 'Done');
      await waitFor(() => expect(screen.queryByRole('radio')).toBeNull());
    }

    it('keeps "Only me" chosen with "Done"', async () => {
      await openSheet();

      await done();

      expect(await screen.findByText(STAYS)).toBeOnTheScreen();
      expect(screen.queryByText(/When you save/)).toBeNull();
      await save();
      await waitFor(() => expect(newWish().title).toBe('Kite'));
      expect(newWish().audience).toBe('only_me');
      expect(await seenBy(contact)).toEqual(NOTHING);
    });

    it('keeps "Only me" chosen after sharing it', async () => {
      await openSheet();
      await fireEvent.press(radio(/^Same as the lists,/));
      await done();
      expect(newWish().audience).toBe('lists');
      await fireEvent.press(await screen.findByLabelText('Who can see this: Everyone'));
      await read();
      await fireEvent.press(radio(/^Only me,/));
      await done();

      await save();

      await waitFor(() => expect(newWish().title).toBe('Kite'));
      expect(newWish().audience).toBe('only_me');
    });

    it('keeps the chosen people', async () => {
      await openSheet();
      await fireEvent.press(radio(/^Only chosen people,/));
      await fireEvent.press(screen.getByRole('checkbox', { name: contact.name }));
      await done();

      await save();

      await waitFor(() => expect(newWish().title).toBe('Kite'));
      expect(newWish().audience).toBe('people');
      expect((await seenBy(otherContact)).title).toBeNull();
    });

    // A "Done" that writes nothing draws the form anew for no one, when the sheet was elsewhere.
    it('is asked about again at "Save"', async () => {
      share(null, 'contacts');
      await openApp('/add');
      await form();
      await screen.findByText('When you save, all your contacts will see it.');
      // Typed first, as typing draws the form anew.
      await fireEvent.changeText(screen.getByLabelText('Title'), 'Kite');
      markChosen(newWish().id);

      await pressSave();

      await waitFor(() => expect(newWish().title).toBe('Kite'));
      expect(newWish().audience).toBe('only_me');
    });

    it('shares on "Save" when the sheet was only closed', async () => {
      await openSheet();
      await fireEvent.press(radio(/^Only me,/));
      await press('button', 'Close');

      await save();

      await waitFor(() => expect(newWish().audience).toBe('lists'));
    });

    const CHANGED = /This wish has changed since you opened it/;

    it.each(['only_me', 'people', 'lists'] as const)(
      'leaves "%s", written on another phone after the form opened',
      async (audience) => {
        share(null, 'contacts');
        await openApp('/add');
        await form();
        await screen.findByText('When you save, all your contacts will see it.');
        // What the sheet on the other phone writes, "Only me" over "Only me" too.
        await act(async () => void (await wishes.updateWish(newWish().id, { audience })));

        await save();

        expect(await screen.findByText(CHANGED)).toBeOnTheScreen();
        // With another audience than "Only me" the label says who, and there is no more to say.
        if (audience === 'only_me') expect(screen.getByText(STAYS)).toBeOnTheScreen();
        expect(screen.queryByText(/When you save/)).toBeNull();
        expect(newWish()).toMatchObject({ title: 'New wish', audience });
        await pressSave();
        await waitFor(() => expect(newWish().title).toBe('Kite'));
        expect(newWish().audience).toBe(audience);
      },
    );

    it('leaves "Only me" chosen on another phone between a failed "Save" and the next', async () => {
      share(null, 'contacts');
      await openApp('/add');
      await form();
      await screen.findByText('Only you can see it now.');
      const opened = newWish().updated_at;
      const written = jest.spyOn(wishes, 'updateWish').mockImplementationOnce(async () => {
        await wishes.updateWish(newWish().id, { audience: 'only_me' });
        throw new ApiError('network');
      });
      // Read again after the failure, so the form has the other phone's write by now.
      await save();
      await waitFor(() => expect(written).toHaveBeenCalledTimes(2));
      await act(() => jest.advanceTimersByTimeAsync(1000));
      expect(newWish().updated_at > opened).toBe(true);

      await pressSave();

      expect(await screen.findByText(CHANGED)).toBeOnTheScreen();
      expect(newWish().audience).toBe('only_me');
    });

    it('leaves "Only me" chosen on another phone while the photo was on its way', async () => {
      share(null, 'contacts');
      const upload = photos.uploadPhoto;
      jest.spyOn(photos, 'uploadPhoto').mockImplementationOnce(async (...args) => {
        await wishes.updateWish(newWish().id, { audience: 'only_me' });
        return upload(...args);
      });
      await openApp('/add');
      await form();
      await screen.findByText('Saving does not change who can see it.');

      await save();

      await waitFor(() => expect(newWish().title).toBe('Kite'));
      expect(newWish()).toMatchObject({ audience: 'only_me', image_path: expect.any(String) });
    });

    it('leaves "Only me" chosen on another phone before the form had read the wish', async () => {
      share(null, 'contacts');
      const write = wishes.updateWish;
      jest.spyOn(wishes, 'updateWish').mockImplementationOnce(async (...args) => {
        const written = await write(...args);
        const answer = { ...written };
        await write(written.id, { audience: 'only_me' });
        return answer;
      });
      await openApp('/add');
      await form();
      await screen.findByText('Only you can see it now.');

      await save();

      expect(await screen.findByText(CHANGED)).toBeOnTheScreen();
      expect(newWish().audience).toBe('only_me');
    });

    it.each([
      ['it was uploaded again after a failure', 'works'],
      ['it was changed on the form', 'change'],
    ])('is shared on the first "Save" though %s', async (_case, second) => {
      share(null, 'contacts');
      if (second === 'works') mock.upload = 'failing';
      await openApp('/add');
      await form();
      const written = jest.spyOn(wishes, 'updateWish');
      if (second === 'works') {
        await screen.findByText(/This photo is not saved yet/);
        mock.upload = 'works';
        await press('button', 'Try again');
      } else {
        await waitFor(() => expect(newWish().image_path).not.toBeNull());
        await press('button', 'Change photo');
        await press('button', 'Choose a photo');
      }
      await waitFor(() => expect(written).toHaveBeenCalledTimes(1));
      await screen.findByText('Only you can see it now.');

      await save();

      await waitFor(() => expect(newWish()).toMatchObject({ title: 'Kite', audience: 'lists' }));
    });

    it('stays private when "Only me" was chosen on another phone before its photo was changed', async () => {
      share(null, 'contacts');
      await openApp('/add');
      await form();
      await waitFor(() => expect(newWish().image_path).not.toBeNull());
      const first = newWish().image_path;
      await act(async () => void (await wishes.updateWish(newWish().id, { audience: 'only_me' })));
      await press('button', 'Change photo');
      await press('button', 'Choose a photo');
      await waitFor(() => expect(newWish().image_path).not.toBe(first));
      expect(await screen.findByText(STAYS)).toBeOnTheScreen();

      await save();

      await waitFor(() => expect(newWish().title).toBe('Kite'));
      expect(newWish().audience).toBe('only_me');
    });

    // "Save" while this phone writes the photo to the wish, before the row is written or before
    // the phone has the answer. "Only me" chosen on another phone at any point still stands.
    const HOLDS = ['the row is not written yet', 'the answer to the photo is not back'] as const;
    const THERE = [
      'nothing',
      '"Only me" before the photo is written',
      '"Only me" between the photo and "Save"',
    ] as const;
    it.each(HOLDS.flatMap((held) => THERE.map((there) => ({ held, there }))))(
      'can be saved while $held, with $there chosen elsewhere',
      async ({ held, there }) => {
        share(null, 'contacts');
        const write = wishes.updateWish;
        let release = () => {};
        const gate = new Promise<void>((resolve) => (release = resolve));
        const chooseThere = (id: string) => write(id, { audience: 'only_me' });
        const written = jest.spyOn(wishes, 'updateWish').mockImplementationOnce(async (...args) => {
          if (there === THERE[1]) await chooseThere(args[0]);
          if (held === HOLDS[0]) await gate;
          const answer = write(...args);
          // A refusal is handed on once the gate opens, as the answer is.
          answer.catch(() => {});
          if (held === HOLDS[1]) await gate;
          return answer;
        });
        await openApp('/add');
        await form();
        await screen.findByText('Only you can see it now.');
        await waitFor(() => expect(written).toHaveBeenCalledTimes(1));
        await act(() => jest.advanceTimersByTimeAsync(1000));
        if (there === THERE[2]) await act(async () => void (await chooseThere(newWish().id)));
        expect(saveButton()).toBeEnabled();

        await save();
        await act(() => jest.advanceTimersByTimeAsync(1000));
        await act(async () => release());
        await act(() => jest.advanceTimersByTimeAsync(1000));

        await waitFor(() => expect(newWish().image_path).not.toBeNull());
        if (there === THERE[0]) {
          await waitFor(() =>
            expect(newWish()).toMatchObject({ title: 'Kite', audience: 'lists' }),
          );
        } else {
          expect(await screen.findByText(CHANGED)).toBeOnTheScreen();
          expect(newWish()).toMatchObject({ title: 'New wish', audience: 'only_me' });
        }
      },
    );

    // "Save" goes on, but the sheet waits: a tap now would be answered with "has changed".
    it('takes no choice in its sheet while its photo is written', async () => {
      share(null, 'contacts');
      const write = wishes.updateWish;
      let release = () => {};
      const written = jest.spyOn(wishes, 'updateWish').mockImplementationOnce(async (...args) => {
        await new Promise<void>((resolve) => (release = resolve));
        return write(...args);
      });
      await openApp('/add');
      await form();
      await waitFor(() => expect(written).toHaveBeenCalledTimes(1));
      await fireEvent.press(await screen.findByLabelText(/^Who can see this: /));
      await act(() => jest.advanceTimersByTimeAsync(1000));
      const lists = () => screen.getByRole('radio', { name: /^Same as the lists,/ });
      expect(lists()).toBeDisabled();

      await act(async () => release());

      await waitFor(() => expect(lists()).toBeEnabled());
    });

    // The limit: the phone cannot tell that write from another phone's.
    it('stays private when the answer to the write of its photo was lost', async () => {
      share(null, 'contacts');
      const write = wishes.updateWish;
      const written = jest.spyOn(wishes, 'updateWish').mockImplementationOnce(async (...args) => {
        await write(...args);
        throw new ApiError('network');
      });
      await openApp('/add');
      await form();
      await screen.findByText('Only you can see it now.');

      await save();

      expect(await screen.findByText(CHANGED)).toBeOnTheScreen();
      expect(newWish().audience).toBe('only_me');
      // The photo and "Save": nothing this phone knows of has moved, so it is not made again.
      expect(written).toHaveBeenCalledTimes(2);
    });

    it('makes no refused "Save" again once the session is over', async () => {
      share(null, 'contacts');
      const write = wishes.updateWish;
      let release = () => {};
      const written = jest.spyOn(wishes, 'updateWish').mockImplementationOnce(async (...args) => {
        const answer = await write(...args);
        await new Promise<void>((resolve) => (release = resolve));
        return answer;
      });
      await openApp('/add');
      await form();
      await screen.findByText('Only you can see it now.');
      await waitFor(() => expect(written).toHaveBeenCalledTimes(1));
      await save();
      await act(() => jest.advanceTimersByTimeAsync(1000));
      await act(() => router.navigate('/me'));
      await press('button', 'Log out');
      await act(() => jest.advanceTimersByTimeAsync(1000));
      mock.userId = owner.id;

      await act(async () => release());
      await act(() => jest.advanceTimersByTimeAsync(1000));

      expect(written).toHaveBeenCalledTimes(2);
      expect(newWish().title).toBe('New wish');
    });

    // The limit: the sheet's last write cannot tell this phone's photo from another write.
    it('can be told of a change when its photo is written during "Done", and saves on the next', async () => {
      share(null, 'contacts');
      const upload = holdNextRead(photos, 'uploadPhoto');
      await openApp('/add');
      await form();
      await fireEvent.press(await screen.findByLabelText(/^Who can see this: /));
      const lists = await screen.findByRole('radio', { name: /^Same as the lists,/ });
      await waitFor(() => expect(lists).toBeEnabled());
      await fireEvent.press(lists);
      const write = wishes.updateWish;
      let release = () => {};
      jest.spyOn(wishes, 'updateWish').mockImplementationOnce(async (...args) => {
        await new Promise<void>((resolve) => (release = resolve));
        return write(...args);
      });
      await press('button', 'Done');
      await act(() => jest.advanceTimersByTimeAsync(1000));
      await act(async () => upload.arrive());
      await act(() => jest.advanceTimersByTimeAsync(1000));
      expect(newWish().image_path).not.toBeNull();
      await act(async () => release());

      expect(await screen.findByText(/has changed since you looked/)).toBeOnTheScreen();
      expect(newWish().audience).toBe('only_me');
      await waitFor(() => expect(screen.getByRole('button', { name: 'Done' })).toBeEnabled());
      await press('button', 'Done');
      await waitFor(() => expect(newWish().audience).toBe('lists'));
    });

    it('has a later photo written once, as nothing hangs on it any more', async () => {
      await openApp('/add');
      await form();
      await screen.findByText('Only you can see it now.');
      await save();
      await fireEvent.press(await screen.findByRole('button', { name: /^Kite, / }));
      await screen.findByRole('button', { name: 'Change photo' });
      const first = newWish().image_path;
      const written = jest.spyOn(wishes, 'updateWish');

      await press('button', 'Change photo');
      await press('button', 'Choose a photo');

      await waitFor(() => expect(newWish().image_path).not.toBe(first));
      expect(written).toHaveBeenCalledTimes(1);
    });

    it('names the people chosen on the other phone once the save has been refused', async () => {
      await openApp('/add');
      await form();
      await screen.findByText('Only you can see it now.');
      await act(async () => {
        await wishAudience.addWishAudience({ wish_id: newWish().id, person_id: contact.id });
        await wishes.updateWish(newWish().id, { audience: 'people' });
      });

      await save();

      await screen.findByText(CHANGED);
      expect(await screen.findByLabelText(`Who can see this: ${contact.name}`)).toBeOnTheScreen();
    });

    it('is saved again after a save whose answer was lost, once that is read', async () => {
      share(null, 'contacts');
      await openApp('/add');
      await form();
      await screen.findByText('Only you can see it now.');
      const write = wishes.updateWish;
      jest.spyOn(wishes, 'updateWish').mockImplementationOnce(async (...args) => {
        await write(...args);
        throw new ApiError('network');
      });
      await save();
      await screen.findByLabelText('Who can see this: Everyone');

      await pressSave();

      await waitFor(() => expect(screen.queryByRole('button', { name: 'Save' })).toBeNull());
      expect(newWish()).toMatchObject({ title: 'Kite', audience: 'lists' });
    });

    it('cannot be chosen over while its save is on the way', async () => {
      await openApp('/add');
      await form();
      await screen.findByText('Only you can see it now.');
      jest.spyOn(wishes, 'updateWish').mockReturnValue(never());

      await save();
      await fireEvent.press(screen.getByLabelText(/^Who can see this: /));

      expect(screen.queryByRole('radio')).toBeNull();
      expect(screen.getByLabelText(/^Who can see this: /)).toBeDisabled();
    });

    it('can be shared from the sheet when it was left unsaved', async () => {
      share(null, 'contacts');
      await openApp('/add');
      await form();
      await press('button', 'Back');
      await fireEvent.press(
        await screen.findByRole('button', { name: 'Who can see “New wish”: Only me' }),
      );
      await read();
      await fireEvent.press(radio(/^Same as the lists,/));
      await done();

      expect((await seenBy(contact)).title).toBe('New wish');
    });
  });

  it('shows its new name when the save is answered, though the reads after it are not', async () => {
    await openApp();
    await press('button', 'Add a wish');
    await form();
    await fireEvent.changeText(screen.getByLabelText('Title'), 'Kite');
    await waitFor(() => expect(saveButton()).toBeEnabled());
    jest.spyOn(wishes, 'fetchWish').mockImplementation(never);
    jest.spyOn(wishes, 'fetchWishes').mockImplementation(never);
    // The grid is being read when "Save" is pressed: that answer has the old name.
    await reread();

    await press('button', 'Save');

    // Who sees it is not said before the new read is in.
    expect(await screen.findByRole('button', { name: /^Kite, .*Checking…$/ })).toBeOnTheScreen();
    expect(screen.queryByText('New wish')).toBeNull();

    // Its own screen too, though its read is not answered either.
    await press('button', /^Kite,/);
    await waitFor(() => expect(screen).toHavePathname(`/wish/${newWish().id}`));
    expect(screen.getAllByText('Kite').length).toBeGreaterThan(0);
    expect(screen.queryByText('New wish')).toBeNull();
    expect(screen.queryByText('Only me')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  });

  it('gets its photo though the reads after its writes are not answered', async () => {
    await openApp();
    await screen.findByRole('button', { name: /^Sofa/ });
    jest.spyOn(wishes, 'fetchWishes').mockImplementation(never);
    jest.spyOn(listItems, 'fetchListItems').mockImplementation(never);

    await act(() => router.navigate(`/add?category=${listId('Christmas')}`));

    await form();
    expect(newWish().image_path).not.toBeNull();
  });
});

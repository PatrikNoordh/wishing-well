// A new photo for one of my own wishes: on the way, failed, replaced, and never left behind.
import * as ImagePicker from 'expo-image-picker';
import { act, fireEvent, screen, waitFor } from 'expo-router/testing-library';
import Storage from 'expo-sqlite/kv-store';
import { Platform } from 'react-native';

import { ApiError } from '@/lib/api/errors';
import * as listItems from '@/lib/api/listItems';
import { PEOPLE } from '@/lib/api/mock/seed';
import { mock } from '@/lib/api/mock/server';
import * as photos from '@/lib/api/photos';
import * as wishes from '@/lib/api/wishes';
import { MOCK_SLOW_UPLOAD_MS } from '@/lib/constants';
import { i18n } from '@/lib/i18n';
import { preparePhoto } from '@/lib/preparePhoto';

import { freshApp, listId, openApp, press, pressSave, seededId } from '../helpers/setupScreens';
import { signIn } from '../helpers/signInSteps';
import { holdNextRead } from '../helpers/slowReads';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
  getPendingResultAsync: jest.fn(),
}));
jest.mock('@/lib/preparePhoto', () => ({ preparePhoto: jest.fn() }));

const picker = jest.mocked(ImagePicker);
const { owner, contact } = PEOPLE;
const OLD = `${owner.id}/old.jpg`;
const taken = (name: string) => ({
  canceled: false as const,
  assets: [{ uri: `file:///${name}.jpg`, width: 4000, height: 3000 }],
});

const sofa = () => mock.db.wishes.find((w) => w.id === seededId('Sofa'));
const files = () => Object.values(mock.db.photos).sort();
/** The file the wish points at, or null. */
const shown = () => {
  const path = sofa()?.image_path;
  return path ? mock.db.photos[path] : null;
};
const flush = () => act(async () => void (await jest.advanceTimersByTimeAsync(0)));

async function openSofa({ photo = true } = {}) {
  if (photo) {
    sofa()!.image_path = OLD;
    mock.db.photos[OLD] = 'file:///old.jpg';
  }
  await openApp(`/wish/${seededId('Sofa')}`);
  await screen.findByRole('header', { name: 'Sofa' });
}

/** "Change photo" or "Add photo", and a picture from the gallery. */
async function pick(name: string, button = 'Change photo') {
  picker.launchImageLibraryAsync.mockResolvedValueOnce(taken(name));
  await press('button', button);
  await press('button', 'Choose a photo');
  await flush();
}

const NOT_SAVED = 'This photo is not saved yet. No network. Check the connection and try again.';
const offline = () => Promise.reject(new ApiError('network'));

beforeAll(() => i18n.changeLanguage('en'));
beforeEach(() => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
  Storage.clearSync();
  freshApp();
  picker.requestCameraPermissionsAsync.mockResolvedValue({
    granted: true,
  } as ImagePicker.CameraPermissionResponse);
  picker.launchCameraAsync.mockResolvedValue(taken('camera'));
  picker.getPendingResultAsync.mockResolvedValue(null);
  // The small copy has no name from the camera file, so a test can tell the two apart.
  jest
    .mocked(preparePhoto)
    .mockImplementation(async ({ uri }) => uri.replace('.jpg', '-small.jpg'));
});

describe('a new photo on a wish', () => {
  it('replaces the old file only once the new one is on the wish', async () => {
    await openSofa();
    const update = jest.spyOn(wishes, 'updateWish');
    const real = update.getMockImplementation()!;
    let filesAtWrite: string[] = [];
    update.mockImplementationOnce((...args) => {
      filesAtWrite = files();
      return real(...args);
    });

    await pick('new');

    expect(filesAtWrite).toEqual(['file:///new-small.jpg', 'file:///old.jpg']);
    expect(shown()).toBe('file:///new-small.jpg');
    expect(files()).toEqual(['file:///new-small.jpg']);
  });

  it('changes nothing but the photo, also on a reserved wish', async () => {
    await openSofa();
    mock.db.reservations.push({ wish_id: sofa()!.id, reserved_by: contact.id, created_at: '' });
    const before = { ...sofa()! };

    await pick('new');

    expect(sofa()).toEqual({
      ...before,
      image_path: expect.any(String),
      updated_at: expect.any(String),
    });
    expect(mock.db.reservations).toContainEqual(expect.objectContaining({ wish_id: before.id }));
  });

  it('gives a wish without a photo one', async () => {
    await openSofa({ photo: false });

    await pick('first', 'Add photo');

    expect(shown()).toBe('file:///first-small.jpg');
    expect(screen.getByRole('button', { name: 'Change photo' })).toBeOnTheScreen();
  });

  it('can be taken with the camera', async () => {
    await openSofa();

    await press('button', 'Change photo');
    await press('button', 'Take a photo');
    await flush();

    expect(files()).toEqual(['file:///camera-small.jpg']);
  });

  it('never sends the file from the camera or the gallery itself', async () => {
    await openSofa();
    const upload = jest.spyOn(photos, 'uploadPhoto');

    await pick('new');

    expect(upload.mock.calls.map(([uri]) => uri)).toEqual(['file:///new-small.jpg']);
    expect(picker.launchImageLibraryAsync).toHaveBeenCalledWith({
      mediaTypes: ['images'],
      quality: 1,
    });
  });

  it('says "Uploading…" until it is saved', async () => {
    await openSofa();
    const upload = holdNextRead(photos, 'uploadPhoto');

    await pick('new');
    expect(screen.getByText('Uploading…')).toBeOnTheScreen();
    expect(shown()).toBe('file:///old.jpg');

    await act(async () => upload.arrive());
    await flush();
    expect(screen.queryByText('Uploading…')).toBeNull();
    expect(shown()).toBe('file:///new-small.jpg');
  });

  it.each(['uploadPhoto', 'updateWish'] as const)(
    'keeps the old photo when %s fails, and a retry finishes',
    async (failing) => {
      await openSofa();
      jest
        .spyOn(failing === 'uploadPhoto' ? photos : wishes, failing as never)
        .mockImplementationOnce(offline as never);

      await pick('new');

      expect(screen.getByText(NOT_SAVED)).toBeOnTheScreen();
      expect(screen.getByText('Not saved')).toBeOnTheScreen();
      expect(shown()).toBe('file:///old.jpg');
      await press('button', 'Try again');
      await flush();
      expect(shown()).toBe('file:///new-small.jpg');
      expect(files()).toEqual(['file:///new-small.jpg']);
    },
  );

  it.each([
    ['the upload', () => photos, 'uploadPhoto'],
    ['the write', () => wishes, 'updateWish'],
  ] as const)('leaves one file when the answer to %s was lost', async (_what, module, name) => {
    await openSofa();
    const api = module() as unknown as Record<string, (...args: unknown[]) => Promise<unknown>>;
    const real = api[name];
    jest.spyOn(api, name).mockImplementationOnce(async (...args) => {
      await real(...args);
      throw new ApiError('network');
    });

    await pick('new');
    await press('button', 'Try again');
    await flush();

    expect(shown()).toBe('file:///new-small.jpg');
    expect(files()).toEqual(['file:///new-small.jpg']);
    expect(screen.queryByText(/not saved/)).toBeNull();
    expect(screen.queryByText(/newer photo/)).toBeNull();
  });

  it('can be given up, which leaves the old photo and no other file', async () => {
    await openSofa();
    jest.spyOn(wishes, 'updateWish').mockImplementationOnce(offline);
    await pick('new');

    await press('button', 'Discard photo');
    await flush();

    expect(screen.queryByText(NOT_SAVED)).toBeNull();
    expect(shown()).toBe('file:///old.jpg');
    expect(files()).toEqual(['file:///old.jpg']);
  });

  it('is kept when given up after it was in fact saved', async () => {
    await openSofa();
    const real = wishes.updateWish;
    jest.spyOn(wishes, 'updateWish').mockImplementationOnce(async (...args) => {
      await real(...args);
      throw new ApiError('network');
    });
    await pick('new');

    await press('button', 'Discard photo');
    await flush();

    expect(shown()).toBe('file:///new-small.jpg');
    expect(files()).toEqual(['file:///new-small.jpg']);
  });

  it('can be replaced by another after it failed', async () => {
    await openSofa();
    jest.spyOn(wishes, 'updateWish').mockImplementationOnce(offline);
    await pick('broken');

    await pick('better');

    expect(shown()).toBe('file:///better-small.jpg');
    expect(files()).toEqual(['file:///better-small.jpg']);
  });

  it('is not replaced by an earlier one that arrives late', async () => {
    await openSofa();
    const upload = holdNextRead(photos, 'uploadPhoto');
    await pick('first');

    await pick('second');
    await act(async () => upload.arrive());
    await flush();

    expect(shown()).toBe('file:///second-small.jpg');
    expect(files()).toEqual(['file:///second-small.jpg']);
  });

  it('waits for an earlier one that is being written, and then takes its place', async () => {
    await openSofa();
    const write = holdNextRead(wishes, 'updateWish');
    await pick('first');

    await pick('second');
    await act(async () => write.arrive());
    await flush();

    expect(shown()).toBe('file:///second-small.jpg');
    expect(files()).toEqual(['file:///second-small.jpg']);
  });

  it('keeps the file on the wish when the answer to its write is lost after another pick', async () => {
    await openSofa();
    const real = wishes.updateWish;
    let lose = () => {};
    jest.spyOn(wishes, 'updateWish').mockImplementationOnce(async (...args) => {
      await real(...args);
      return new Promise((_resolve, reject) => {
        lose = () => reject(new ApiError('network'));
      });
    });
    await pick('first');
    jest.spyOn(photos, 'uploadPhoto').mockImplementationOnce(offline);

    await pick('second');
    await act(async () => lose());
    await flush();

    expect(screen.getByText(NOT_SAVED)).toBeOnTheScreen();
    expect(shown()).toBe('file:///first-small.jpg');
  });

  it('keeps the saved file when a retry is overtaken after a lost answer', async () => {
    await openSofa();
    const real = wishes.updateWish;
    jest.spyOn(wishes, 'updateWish').mockImplementationOnce(async (...args) => {
      await real(...args);
      throw new ApiError('network');
    });
    await pick('first');
    const upload = holdNextRead(photos, 'uploadPhoto');
    await press('button', 'Try again');
    await flush();
    jest.spyOn(photos, 'uploadPhoto').mockImplementationOnce(offline);

    await pick('second');
    await act(async () => upload.arrive());
    await flush();

    expect(shown()).toBe('file:///first-small.jpg');
    await press('button', 'Discard photo');
    await flush();
    expect(shown()).toBe('file:///first-small.jpg');
    expect(files()).toEqual(['file:///first-small.jpg']);
  });

  it('does not write over a photo saved from another phone meanwhile', async () => {
    await openSofa();
    const upload = holdNextRead(photos, 'uploadPhoto');
    await pick('mine');
    const other = `${owner.id}/other.jpg`;
    mock.db.photos[other] = 'file:///other.jpg';
    sofa()!.image_path = other;

    await act(async () => upload.arrive());
    await flush();

    expect(shown()).toBe('file:///other.jpg');
    expect(Object.values(mock.db.photos)).not.toContain('file:///mine-small.jpg');
    expect(
      screen.getByText('“Sofa” has a newer photo already, so yours was not used.'),
    ).toBeOnTheScreen();
  });

  it('leaves no file when the wish is deleted while it uploads', async () => {
    await openSofa();
    const upload = holdNextRead(photos, 'uploadPhoto');
    await pick('new');

    await press('button', 'Delete wish');
    await press('button', 'Delete');
    await flush();
    await act(async () => upload.arrive());
    await flush();

    expect(files()).toEqual([]);
  });

  it('leaves no file when the wish was deleted on another phone', async () => {
    await openSofa();
    const upload = holdNextRead(photos, 'uploadPhoto');
    await pick('new');
    mock.db.wishes = mock.db.wishes.filter((w) => w.title !== 'Sofa');
    delete mock.db.photos[OLD];

    await act(async () => upload.arrive());
    await flush();

    expect(files()).toEqual([]);
    expect(await screen.findByRole('header', { name: 'This wish is gone' })).toBeOnTheScreen();
  });

  it('is not shown from the phone once a delete that failed half way removed its file', async () => {
    await openSofa();
    await pick('new');
    jest.spyOn(wishes, 'deleteWish').mockImplementationOnce(offline);

    await press('button', 'Delete wish');
    await press('button', 'Delete');
    await flush();

    expect(files()).toEqual([]);
    expect(
      screen.container
        .queryAll(({ type }) => type === 'Image')
        .map(({ props }) => props.source.uri),
    ).not.toContain('file:///new.jpg');
  });

  it('leaves no file when the wish is deleted after the row could not be written', async () => {
    await openSofa();
    jest.spyOn(wishes, 'updateWish').mockImplementationOnce(offline);
    await pick('new');

    await press('button', 'Delete wish');
    await press('button', 'Delete');
    await flush();

    expect(files()).toEqual([]);
  });

  it.each([
    ['and leaves no file when the wish is gone', true, []],
    ['and keeps the photo to retry when the wish is still there', false, ['file:///new-small.jpg']],
  ])('after a delete that was not answered, %s', async (_case, gone, left) => {
    await openSofa();
    jest.spyOn(wishes, 'updateWish').mockImplementationOnce(offline);
    await pick('new');
    const remove = wishes.deleteWish;
    jest.spyOn(wishes, 'deleteWish').mockImplementationOnce(async (id) => {
      if (gone) await remove(id);
      return offline();
    });

    await press('button', 'Delete wish');
    await press('button', 'Delete');
    await flush();

    expect(files()).toEqual(left);
    if (!gone) expect(screen.getByText(NOT_SAVED)).toBeOnTheScreen();
  });

  it('after a delete that was not answered, keeps the files while the wish cannot be read', async () => {
    await openSofa();
    jest.spyOn(wishes, 'updateWish').mockImplementationOnce(offline);
    await pick('new');
    jest.spyOn(wishes, 'deleteWish').mockImplementationOnce(offline);
    jest.spyOn(wishes, 'fetchWish').mockImplementation(offline);

    await press('button', 'Delete wish');
    await press('button', 'Delete');
    await flush();

    // The delete took the old photo's file. The new one is kept, and still offered for a retry.
    expect(files()).toEqual(['file:///new-small.jpg']);
    expect(screen.getByText(NOT_SAVED)).toBeOnTheScreen();
  });

  it('shows a failure in its place on the wish, without a toast', async () => {
    await openSofa();
    jest.spyOn(photos, 'uploadPhoto').mockImplementationOnce(offline);

    await pick('new');

    expect(screen.getByText(NOT_SAVED)).toBeOnTheScreen();
    expect(screen.queryByText(/The photo of/)).toBeNull();
  });

  it('forgets what the picker was opened for once it has answered', async () => {
    await openSofa();
    const set = jest.spyOn(Storage, 'setItemSync');

    await pick('new');

    expect(set).toHaveBeenCalledWith('cameraTarget', expect.stringContaining(sofa()!.id));
    expect(Storage.getItemSync('cameraTarget')).toBe('');
  });

  it('is told in a toast when it fails while another screen covers the wish', async () => {
    await openSofa();
    const upload = holdNextRead(photos, 'uploadPhoto');
    await pick('new');
    await press('button', 'Edit');

    mock.network = 'offline';
    await act(async () => upload.arrive());
    await flush();

    expect(screen.getByText('The photo of “Sofa” could not be saved.')).toBeOnTheScreen();
  });

  it('is told in a toast when it fails after the wish is left', async () => {
    await openSofa();
    const upload = holdNextRead(photos, 'uploadPhoto');
    await pick('new');
    await press('button', 'Back');

    mock.network = 'offline';
    await act(async () => upload.arrive());
    await flush();

    expect(screen.getByText('The photo of “Sofa” could not be saved.')).toBeOnTheScreen();
  });

  it('goes no further once the person has logged out', async () => {
    await openSofa();
    const upload = holdNextRead(photos, 'uploadPhoto');
    const update = jest.spyOn(wishes, 'updateWish');
    await pick('new');
    await press('button', 'Back');
    await press('tab', 'Me');
    await press('button', 'Log out');
    await screen.findByRole('button', { name: 'Send code' });
    await signIn('bo@example.com');

    await act(async () => upload.arrive());
    await flush();

    expect(update).not.toHaveBeenCalled();
    expect(shown()).toBe('file:///old.jpg');
    expect(screen.queryByText(/could not be saved/)).toBeNull();
  });
});

describe('a new wish whose photo is on its way', () => {
  const newWish = () => mock.db.wishes.at(-1)!;
  const addAndName = async (title: string) => {
    await press('button', 'Add a wish');
    await screen.findByText('Saved. What is it?');
    await fireEvent.changeText(screen.getByLabelText('Title'), title);
    await pressSave();
    await waitFor(() => expect(screen).toHavePathname('/'));
  };

  it('can be saved, and a failure is told and can be retried from the wish', async () => {
    const upload = holdNextRead(photos, 'uploadPhoto');
    await openApp();
    await addAndName('Kite');
    expect(await screen.findByRole('button', { name: /^Kite.*Uploading…/ })).toBeOnTheScreen();

    mock.network = 'offline';
    await act(async () => upload.arrive());
    await flush();
    mock.network = 'online';

    expect(screen.getByText('The photo of “Kite” could not be saved.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: /^Kite.*Not saved/ }));
    await screen.findByRole('header', { name: 'Kite' });
    await press('button', 'Try again');
    await flush();
    expect(mock.db.photos[newWish().image_path!]).toBe('file:///camera-small.jpg');
    expect(files()).toEqual(['file:///camera-small.jpg']);
  });

  it('shows a failure on its form, without a toast', async () => {
    jest.spyOn(photos, 'uploadPhoto').mockImplementationOnce(offline);
    await openApp();

    await press('button', 'Add a wish');

    expect(await screen.findByText(NOT_SAVED)).toBeOnTheScreen();
    expect(screen.queryByText(/The photo of/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Change photo' })).toBeOnTheScreen();
    expect(newWish().audience).toBe('only_me');
  });

  it('says so when the wish could not be saved after Add was left', async () => {
    const create = holdNextRead(wishes, 'createWish');
    await openApp();
    await press('button', 'Add a wish');
    await flush();
    await press('button', 'Back');

    mock.network = 'offline';
    await act(async () => create.arrive());
    await flush();

    expect(screen.getByText('Your new wish could not be saved. Add it again.')).toBeOnTheScreen();
  });

  it('shows that the wish could not be saved on Add, without a toast', async () => {
    mock.network = 'offline';
    await openApp();

    await press('button', 'Add a wish');

    expect(await screen.findByText(/No network/)).toBeOnTheScreen();
    expect(screen.queryByText(/could not be saved/)).toBeNull();
  });

  it('cannot be changed while its form is being saved', async () => {
    await openApp();
    await press('button', 'Add a wish');
    await screen.findByText('Saved. What is it?');
    await flush();
    holdNextRead(wishes, 'updateWish');
    await fireEvent.changeText(screen.getByLabelText('Title'), 'Kite');

    await pressSave();

    expect(screen.getByRole('button', { name: 'Change photo' })).toBeDisabled();
  });

  it('sends the photo even when the category fails after Add was left', async () => {
    const file = holdNextRead(listItems, 'addListItem');
    await openApp(`/?category=${listId('Christmas')}`);
    await press('button', 'Add a wish');
    await flush();
    await press('button', 'Back');

    mock.network = 'offline';
    await act(async () => file.answer());
    mock.network = 'online';
    await act(async () => file.arrive());
    await flush();

    expect(files()).toEqual(['file:///camera-small.jpg']);
    expect(
      screen.getByText('The categories of “New wish” could not all be saved.'),
    ).toBeOnTheScreen();
  });

  it('can be tried slow and failing from the developer screen', async () => {
    await openApp('/developer');
    await fireEvent.press(await screen.findByRole('button', { name: 'Uploads are slow' }));
    expect(mock.upload).toBe('slow');
    const path = photos.newPhotoPath(owner.id);
    const sent = photos.uploadPhoto('file:///small.jpg', path);
    await act(async () => void (await jest.advanceTimersByTimeAsync(MOCK_SLOW_UPLOAD_MS - 1)));
    expect(mock.db.photos[path]).toBeUndefined();
    await act(async () => void (await jest.advanceTimersByTimeAsync(1)));
    await sent;
    expect(mock.db.photos[path]).toBe('file:///small.jpg');

    await press('button', 'Uploads fail');
    await expect(photos.uploadPhoto('file:///small.jpg', path)).rejects.toMatchObject({
      code: 'network',
    });
  });
});

describe('a photo Android held while the camera was open', () => {
  beforeEach(() => {
    Platform.OS = 'android';
  });
  afterEach(() => {
    Platform.OS = 'ios';
  });

  /** Android closes the app while the camera is open, from whatever opened it. */
  const closedWithCameraOpen = async (open: () => Promise<void>) => {
    picker.launchCameraAsync.mockReturnValue(new Promise(() => {}));
    await open();
    await flush();
    expect(picker.launchCameraAsync).toHaveBeenCalled();
    const kept = Storage.getItemSync('cameraTarget');
    await screen.unmount();
    Storage.setItemSync('cameraTarget', kept!);
    picker.getPendingResultAsync.mockResolvedValueOnce(
      taken('held') as ImagePicker.ImagePickerResult,
    );
  };

  it('is saved in the category that was selected', async () => {
    await closedWithCameraOpen(async () => {
      await openApp(`/?category=${listId('Christmas')}`);
      await press('button', 'Add a wish');
    });

    await openApp();
    await screen.findByText('Saved. What is it?');
    await flush();

    expect(mock.db.list_items).toContainEqual(
      expect.objectContaining({
        list_id: listId('Christmas'),
        wish_id: mock.db.wishes.at(-1)!.id,
      }),
    );
    expect(files()).toEqual(['file:///held-small.jpg']);
  });

  it('goes to the wish that was getting a new photo, and makes no new wish', async () => {
    await closedWithCameraOpen(async () => {
      await openSofa();
      await press('button', 'Change photo');
      await press('button', 'Take a photo');
    });
    const before = mock.db.wishes.length;

    await openApp();
    await screen.findByRole('header', { name: 'Sofa' });
    await flush();

    expect(mock.db.wishes).toHaveLength(before);
    expect(shown()).toBe('file:///held-small.jpg');
    expect(files()).toEqual(['file:///held-small.jpg']);
  });

  it('is dropped when someone else was taking it', async () => {
    await closedWithCameraOpen(async () => {
      await openApp();
      await press('button', 'Add a wish');
    });
    mock.userId = contact.id;
    const before = mock.db.wishes.length;

    await openApp();
    await flush();

    expect(screen).toHavePathname('/');
    expect(mock.db.wishes).toHaveLength(before);
  });
});

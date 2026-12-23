import * as ImagePicker from 'expo-image-picker';
import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { Linking, Platform } from 'react-native';

import * as listItems from '@/lib/api/listItems';
import { ApiError } from '@/lib/api/errors';
import { mock } from '@/lib/api/mock/server';
import * as photos from '@/lib/api/photos';
import { i18n } from '@/lib/i18n';
import { preparePhoto } from '@/lib/preparePhoto';

import { freshApp, listId, openApp, press, pressSave } from '../helpers/setupScreens';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(),
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
  getPendingResultAsync: jest.fn(),
}));
jest.mock('@/lib/preparePhoto', () => ({ preparePhoto: jest.fn() }));

const picker = jest.mocked(ImagePicker);
const photo = { uri: 'file:///camera.jpg', width: 4000, height: 3000 };
const taken = { canceled: false as const, assets: [photo] };
const canceled = { canceled: true as const, assets: null };
const allow = (granted: boolean) =>
  picker.requestCameraPermissionsAsync.mockResolvedValue({
    granted,
  } as ImagePicker.CameraPermissionResponse);

const HIDDEN = { includeHiddenElements: true };
const myWishes = () => mock.db.wishes.filter((w) => w.title === 'New wish');
const form = () => screen.findByText('Saved. What is it?');

describe('adding a wish', () => {
  beforeAll(() => i18n.changeLanguage('en'));
  beforeEach(() => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
    freshApp();
    allow(true);
    picker.launchCameraAsync.mockResolvedValue(taken);
    picker.launchImageLibraryAsync.mockResolvedValue(taken);
    picker.getPendingResultAsync.mockResolvedValue(null);
    jest.mocked(preparePhoto).mockResolvedValue('file:///small.jpg');
  });

  it('opens the camera one tap from the start screen', async () => {
    await openApp();

    await press('button', 'Add a wish');

    await waitFor(() => expect(picker.launchCameraAsync).toHaveBeenCalledTimes(1));
  });

  it('opens one Add and one camera on a double tap', async () => {
    picker.launchCameraAsync.mockReturnValue(new Promise(() => {}));
    await openApp();
    const button = screen.getByRole('button', { name: 'Add a wish' });

    await fireEvent.press(button);
    await fireEvent.press(button);

    await waitFor(() => expect(picker.launchCameraAsync).toHaveBeenCalled());
    expect(screen.getAllByRole('header', { name: 'Add a wish', ...HIDDEN })).toHaveLength(1);
    expect(picker.launchCameraAsync).toHaveBeenCalledTimes(1);
  });

  it('opens one picker when a button in Add is tapped while the camera opens', async () => {
    picker.launchCameraAsync.mockReturnValue(new Promise(() => {}));
    await openApp();
    await press('button', 'Add a wish');
    await waitFor(() => expect(picker.launchCameraAsync).toHaveBeenCalled());

    await press('button', 'Take a photo');
    await press('button', 'Choose a photo');

    expect(picker.requestCameraPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(picker.launchCameraAsync).toHaveBeenCalledTimes(1);
    expect(picker.launchImageLibraryAsync).not.toHaveBeenCalled();
  });

  it('saves the small copy at once, as only mine, and opens its form', async () => {
    await openApp();

    await press('button', 'Add a wish');

    expect(await form()).toBeOnTheScreen();
    expect(preparePhoto).toHaveBeenCalledWith(photo);
    expect(myWishes()).toEqual([expect.objectContaining({ audience: 'only_me' })]);
    expect(Object.values(mock.db.photos)).toEqual(['file:///small.jpg']);
    expect(await screen.findByLabelText('Who can see this: Only me')).toBeOnTheScreen();
    expect(picker.requestMediaLibraryPermissionsAsync).not.toHaveBeenCalled();
  });

  it('opens the form at once while the photo says "Uploading…"', async () => {
    jest.spyOn(photos, 'uploadPhoto').mockReturnValue(new Promise(() => {}));
    await openApp();

    await press('button', 'Add a wish');

    expect(await form()).toBeOnTheScreen();
    expect(screen.getByText('Uploading…')).toBeOnTheScreen();
  });

  it('saves the title and note, and goes back to my wishes', async () => {
    await openApp();
    await press('button', 'Add a wish');
    await form();

    await fireEvent.changeText(screen.getByLabelText('Title'), '  Kite  ');
    await pressSave();

    await waitFor(() => expect(screen).toHavePathname('/'));
    expect(mock.db.wishes.at(-1)).toMatchObject({ title: 'Kite', note: null });
    expect(await screen.findByRole('button', { name: /^Kite/ })).toBeOnTheScreen();
  });

  it('saves a link, price, currency and shop with the new wish', async () => {
    await openApp();
    await press('button', 'Add a wish');
    await form();

    await fireEvent.changeText(screen.getByLabelText('Title'), 'Kite');
    await fireEvent.changeText(screen.getByLabelText('Link'), 'example.com/kite');
    await fireEvent.changeText(screen.getByLabelText('Price'), '1 299,50');
    await fireEvent.changeText(screen.getByLabelText('Shop'), 'Example Toys');
    await pressSave();

    await waitFor(() => expect(screen).toHavePathname('/'));
    expect(mock.db.wishes.at(-1)).toMatchObject({
      url: 'https://example.com/kite',
      price: 1299.5,
      currency: 'SEK',
      store_name: 'Example Toys',
      audience: 'lists',
    });
  });

  it('asks before what is typed in the new form is lost', async () => {
    await openApp();
    await press('button', 'Add a wish');
    await form();
    await fireEvent.changeText(screen.getByLabelText('Price'), '100');

    await press('button', 'Back');
    expect(screen.getByRole('header', { name: 'Discard your changes?' })).toBeOnTheScreen();
    expect(screen).toHavePathname('/add');
    await press('button', 'Discard');

    expect(screen).toHavePathname('/');
    expect(myWishes()).toEqual([expect.objectContaining({ audience: 'only_me', price: null })]);
  });

  it('asks for a title, and keeps the wish when the form is left', async () => {
    await openApp();
    await press('button', 'Add a wish');
    await form();

    await fireEvent.changeText(screen.getByLabelText('Title'), '   ');
    await pressSave();
    expect(screen.getByText('Write a title.')).toBeOnTheScreen();
    await press('button', 'Back');

    expect(screen).toHavePathname('/');
    expect(myWishes()).toHaveLength(1);
  });

  it('does not write a title or note that is too long', async () => {
    await openApp();
    await press('button', 'Add a wish');
    await form();

    await fireEvent.changeText(screen.getByLabelText('Title'), 'a'.repeat(121));
    await pressSave();

    expect(await screen.findByText(/Something is too long/)).toBeOnTheScreen();
    expect(mock.db.wishes.at(-1)).toMatchObject({ title: 'New wish', audience: 'only_me' });
  });

  it('puts the wish in the category that is selected', async () => {
    await openApp();
    await fireEvent.press(await screen.findByRole('button', { name: 'Christmas' }));

    await press('button', 'Add a wish');
    await form();

    const [wish] = myWishes();
    expect(mock.db.list_items).toContainEqual(
      expect.objectContaining({ list_id: listId('Christmas'), wish_id: wish.id }),
    );
  });

  it('saves in All when the category is gone', async () => {
    await openApp(`/add?category=00000000-0000-4000-8000-999999999999`);

    expect(await form()).toBeOnTheScreen();
    expect(myWishes()).toHaveLength(1);
  });

  it('offers the gallery when the camera is canceled', async () => {
    picker.launchCameraAsync.mockResolvedValue(canceled);
    await openApp();
    await press('button', 'Add a wish');
    expect(myWishes()).toHaveLength(0);

    await press('button', 'Choose a photo');

    expect(await form()).toBeOnTheScreen();
    expect(picker.requestMediaLibraryPermissionsAsync).not.toHaveBeenCalled();
  });

  it('offers the gallery and the settings when the camera is not allowed', async () => {
    allow(false);
    const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    await openApp();

    await press('button', 'Add a wish');

    expect(await screen.findByText(/The camera is not allowed/)).toBeOnTheScreen();
    expect(picker.launchCameraAsync).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Choose a photo' })).toBeOnTheScreen();
    await press('button', 'Open settings');
    expect(openSettings).toHaveBeenCalled();
  });

  it('says so when there is no camera', async () => {
    picker.launchCameraAsync.mockRejectedValue(new Error('no camera'));
    await openApp();

    await press('button', 'Add a wish');

    expect(await screen.findByText(/The camera could not be opened/)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Choose a photo' })).toBeOnTheScreen();
  });

  it('keeps the photo when saving fails, and a retry makes one wish', async () => {
    await openApp();
    mock.network = 'offline';
    await press('button', 'Add a wish');
    expect(await screen.findByText(/No network/)).toBeOnTheScreen();

    mock.network = 'online';
    await press('button', 'Try again');

    expect(await form()).toBeOnTheScreen();
    expect(myWishes()).toHaveLength(1);
    expect(picker.launchCameraAsync).toHaveBeenCalledTimes(1);
  });

  it('retries only what is left when the category could not be saved', async () => {
    // The network goes just after the wish is written.
    const { db } = mock;
    const push = db.wishes.push.bind(db.wishes);
    db.wishes.push = (...rows) => {
      mock.network = 'offline';
      return push(...rows);
    };
    await openApp(`/add?category=${listId('Christmas')}`);
    expect(await screen.findByText(/No network/)).toBeOnTheScreen();

    mock.network = 'online';
    await press('button', 'Try again');

    expect(await form()).toBeOnTheScreen();
    expect(myWishes()).toHaveLength(1);
    expect(db.list_items.filter((i) => i.wish_id === myWishes()[0].id)).toHaveLength(1);
  });

  it('writes the wish before its photo, and a failed photo makes no second wish', async () => {
    const upload = jest.spyOn(photos, 'uploadPhoto').mockImplementationOnce(async () => {
      // The row is there before the file is sent.
      expect(myWishes()).toEqual([expect.objectContaining({ image_path: null })]);
      throw new ApiError('network');
    });
    await openApp();

    await press('button', 'Add a wish');
    expect(await screen.findByText(/No network/)).toBeOnTheScreen();
    expect(myWishes()).toHaveLength(1);

    await press('button', 'Try again');

    expect(await form()).toBeOnTheScreen();
    expect(myWishes()).toEqual([
      expect.objectContaining({ image_path: expect.stringContaining('/') }),
    ]);
    expect(upload).toHaveBeenCalledTimes(2);
    expect(Object.values(mock.db.photos)).toEqual(['file:///small.jpg']);
  });

  it('keeps the photo and makes one wish when preparing it fails once', async () => {
    jest.mocked(preparePhoto).mockRejectedValueOnce(new Error('broken'));
    await openApp();
    await press('button', 'Add a wish');
    expect(
      await screen.findByText('This photo is not saved yet. Something went wrong. Try again.'),
    ).toBeOnTheScreen();

    await press('button', 'Try again');

    await waitFor(() => expect(Object.values(mock.db.photos)).toEqual(['file:///small.jpg']));
    expect(preparePhoto).toHaveBeenLastCalledWith(photo);
    expect(myWishes()).toHaveLength(1);
  });

  it('counts a category write whose answer was lost as done when it is sent again', async () => {
    const write = listItems.addListItem;
    jest.spyOn(listItems, 'addListItem').mockImplementationOnce(async (item) => {
      await write(item);
      throw new ApiError('network');
    });
    await openApp(`/add?category=${listId('Christmas')}`);
    expect(await screen.findByText(/No network/)).toBeOnTheScreen();

    await press('button', 'Try again');

    expect(await form()).toBeOnTheScreen();
    expect(mock.db.list_items.filter((i) => i.wish_id === myWishes()[0].id)).toHaveLength(1);
  });

  it('does not write the category again when only the photo is left', async () => {
    const write = jest.spyOn(listItems, 'addListItem');
    jest.spyOn(photos, 'uploadPhoto').mockRejectedValueOnce(new ApiError('network'));
    await openApp(`/add?category=${listId('Christmas')}`);
    await screen.findByText(/No network/);

    await press('button', 'Try again');

    expect(await form()).toBeOnTheScreen();
    expect(write).toHaveBeenCalledTimes(1);
  });

  it('says so when the new wish disappears while its form is open', async () => {
    await openApp();
    await press('button', 'Add a wish');
    await form();
    mock.db.wishes = mock.db.wishes.filter((w) => w.title !== 'New wish');

    await fireEvent.changeText(screen.getByLabelText('Title'), 'Kite');
    await pressSave();

    expect(await screen.findByRole('header', { name: 'This wish is gone' })).toBeOnTheScreen();
  });

  it('shows the wish in its category after a lost category write, without a retry', async () => {
    const write = listItems.addListItem;
    jest.spyOn(listItems, 'addListItem').mockImplementationOnce(async (item) => {
      await write(item);
      throw new ApiError('network');
    });
    await openApp(`/?category=${listId('Christmas')}`);
    await screen.findByRole('button', { name: /^Cookbook/ });
    await press('button', 'Add a wish');
    await screen.findByText(/No network/);

    await press('button', 'Back');

    expect(await screen.findByRole('button', { name: /^New wish/ })).toBeOnTheScreen();
  });

  it('does not ask for a held photo outside Android', async () => {
    await openApp();
    await screen.findByText('Sofa');

    expect(picker.getPendingResultAsync).not.toHaveBeenCalled();
  });

  it('saves the photo Android held on to after closing the app', async () => {
    Platform.OS = 'android';
    try {
      picker.getPendingResultAsync.mockResolvedValueOnce(taken);

      await openApp();

      expect(await form()).toBeOnTheScreen();
      expect(myWishes()).toHaveLength(1);
      expect(picker.launchCameraAsync).not.toHaveBeenCalled();
    } finally {
      Platform.OS = 'ios';
    }
  });
});

import * as ImagePicker from 'expo-image-picker';
import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { Linking, Platform } from 'react-native';

import { mock } from '@/lib/api/mock/server';
import { i18n } from '@/lib/i18n';
import { preparePhoto } from '@/lib/preparePhoto';

import { freshApp, listId, openApp, press } from './setupScreens';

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

const myWishes = () => mock.db.wishes.filter((w) => w.title === 'New wish');
const form = () => screen.findByText('Saved. What is it?');

describe('adding a wish', () => {
  beforeAll(() => i18n.changeLanguage('en'));
  beforeEach(() => {
    jest.clearAllMocks();
    freshApp();
    allow(true);
    picker.launchCameraAsync.mockResolvedValue(taken);
    picker.launchImageLibraryAsync.mockResolvedValue(taken);
    picker.getPendingResultAsync.mockResolvedValue(null);
    jest.mocked(preparePhoto).mockResolvedValue('file:///small.jpg');
  });

  it('opens the camera one tap from the start screen, also on a double tap', async () => {
    picker.launchCameraAsync.mockReturnValue(new Promise(() => {}));
    await openApp();

    await press('button', 'Add a wish');
    await fireEvent.press(screen.getByRole('button', { name: 'Take a photo' }));

    expect(picker.launchCameraAsync).toHaveBeenCalledTimes(1);
  });

  it('saves the small copy at once, following the lists, and opens its form', async () => {
    await openApp();

    await press('button', 'Add a wish');

    expect(await form()).toBeOnTheScreen();
    expect(preparePhoto).toHaveBeenCalledWith(photo);
    expect(myWishes()).toEqual([expect.objectContaining({ audience: 'lists' })]);
    expect(Object.values(mock.db.photos)).toEqual(['file:///small.jpg']);
    expect(await screen.findByLabelText('Who can see this: Only me')).toBeOnTheScreen();
    expect(picker.requestMediaLibraryPermissionsAsync).not.toHaveBeenCalled();
  });

  it('saves the title and note, and goes back to my wishes', async () => {
    await openApp();
    await press('button', 'Add a wish');
    await form();

    await fireEvent.changeText(screen.getByLabelText('Title'), '  Kite  ');
    await press('button', 'Save');

    await waitFor(() => expect(screen).toHavePathname('/'));
    expect(mock.db.wishes.at(-1)).toMatchObject({ title: 'Kite', note: null });
    expect(await screen.findByRole('button', { name: /^Kite/ })).toBeOnTheScreen();
  });

  it('asks for a title, and keeps the wish when the form is left', async () => {
    await openApp();
    await press('button', 'Add a wish');
    await form();

    await fireEvent.changeText(screen.getByLabelText('Title'), '   ');
    await press('button', 'Save');
    expect(screen.getByText('Write a title.')).toBeOnTheScreen();
    await press('button', 'Back');

    expect(screen).toHavePathname('/');
    expect(myWishes()).toHaveLength(1);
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

  it('says so when the new wish disappears while its form is open', async () => {
    await openApp();
    await press('button', 'Add a wish');
    await form();
    mock.db.wishes = mock.db.wishes.filter((w) => w.title !== 'New wish');

    await fireEvent.changeText(screen.getByLabelText('Title'), 'Kite');
    await press('button', 'Save');

    expect(await screen.findByText('You can no longer do that.')).toBeOnTheScreen();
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

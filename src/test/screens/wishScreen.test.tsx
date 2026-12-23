import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { Linking } from 'react-native';

import { ApiError } from '@/lib/api/errors';
import { PEOPLE } from '@/lib/api/mock/seed';
import { mock } from '@/lib/api/mock/server';
import * as photos from '@/lib/api/photos';
import * as wishes from '@/lib/api/wishes';
import { i18n } from '@/lib/i18n';

import { freshApp, openApp, press, seededId } from '../helpers/setupScreens';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({ getPendingResultAsync: jest.fn(async () => null) }));

const openWish = (title: string) => openApp(`/wish/${seededId(title)}`);

describe('a wish of mine', () => {
  beforeAll(() => i18n.changeLanguage('en'));
  beforeEach(() => {
    jest.restoreAllMocks();
    freshApp();
  });

  it('shows its title, price, shop, categories and who sees it', async () => {
    await openWish('Reading lamp');

    expect(await screen.findByRole('header', { name: 'Reading lamp' })).toBeOnTheScreen();
    expect(screen.getByText(/549/)).toBeOnTheScreen();
    expect(screen.getByText('Example Lighting')).toBeOnTheScreen();
    expect(await screen.findByText('Categories: Christmas, Home decor')).toBeOnTheScreen();
    expect(await screen.findByLabelText('Who can see this: Everyone')).toBeOnTheScreen();
  });

  it('opens the link in the shop, and says so when it cannot', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no browser'));
    await openWish('Reading lamp');
    await screen.findByRole('header', { name: 'Reading lamp' });

    await press('button', 'Open in shop');

    expect(open).toHaveBeenCalledWith('https://example.com/reading-lamp');
    expect(await screen.findByText('The link could not be opened.')).toBeOnTheScreen();
  });

  it('shows the note, and no shop button without a link', async () => {
    await openWish('Sofa');

    expect(await screen.findByText('Two seats, dark green.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Open in shop' })).toBeNull();
  });

  it.each([
    ['is removed', () => '00000000-0000-4000-8000-999999999999'],
    ["is someone else's", () => seededId('Running shoes')],
  ])('says the wish is gone when it %s', async (_case, id) => {
    mock.db.lists.forEach((list) => (list.share = 'contacts'));
    await openApp(`/wish/${id()}`);

    expect(await screen.findByRole('header', { name: 'This wish is gone' })).toBeOnTheScreen();
  });

  it('says what went wrong and tries again', async () => {
    mock.network = 'failing';
    await openWish('Sofa');
    expect(await screen.findByText('Something went wrong. Try again.')).toBeOnTheScreen();

    mock.network = 'online';
    await press('button', 'Try again');

    expect(await screen.findByRole('header', { name: 'Sofa' })).toBeOnTheScreen();
  });

  it('deletes a wish after a confirmation', async () => {
    await openWish('Sofa');
    await screen.findByRole('header', { name: 'Sofa' });

    await press('button', 'Delete wish');
    expect(mock.db.wishes.map((w) => w.title)).toContain('Sofa');
    await press('button', 'Delete');

    await waitFor(() => expect(screen).toHavePathname('/'));
    expect(mock.db.wishes.map((w) => w.title)).not.toContain('Sofa');
  });

  it('keeps the wish on "Cancel"', async () => {
    await openWish('Sofa');
    await screen.findByRole('header', { name: 'Sofa' });

    await press('button', 'Delete wish');
    expect(screen.getByRole('header', { name: 'Delete “Sofa”?' })).toBeOnTheScreen();
    await press('button', 'Cancel');

    expect(screen.queryByRole('header', { name: 'Delete “Sofa”?' })).toBeNull();
    expect(mock.db.wishes.map((w) => w.title)).toContain('Sofa');
  });

  it('takes the deleted wish off "All" at once', async () => {
    await openApp();
    await fireEvent.press(await screen.findByRole('button', { name: /^Sofa/ }));
    await screen.findByRole('header', { name: 'Sofa' });

    await press('button', 'Delete wish');
    // The next read never answers, so only what the delete itself says can take the card away.
    jest.spyOn(wishes, 'fetchWishes').mockReturnValue(new Promise(() => {}));
    await press('button', 'Delete');

    await waitFor(() => expect(screen).toHavePathname('/'));
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Sofa/ })).toBeNull());
  });

  it('removes the photo before the wish, and keeps both when that fails', async () => {
    const sofa = mock.db.wishes.find((w) => w.title === 'Sofa')!;
    const path = `${PEOPLE.owner.id}/sofa.jpg`;
    sofa.image_path = path;
    mock.db.photos[path] = 'file:///sofa.jpg';
    const remove = jest.spyOn(photos, 'deletePhoto').mockRejectedValueOnce(new ApiError('network'));
    const removeRow = jest.spyOn(wishes, 'deleteWish');
    await openWish('Sofa');
    await screen.findByRole('header', { name: 'Sofa' });

    await press('button', 'Delete wish');
    await press('button', 'Delete');

    expect(await screen.findByText(/No network/)).toBeOnTheScreen();
    expect(removeRow).not.toHaveBeenCalled();
    expect(mock.db.wishes).toContainEqual(expect.objectContaining({ image_path: path }));

    await press('button', 'Delete wish');
    await press('button', 'Delete');

    await waitFor(() => expect(screen).toHavePathname('/'));
    expect(remove.mock.invocationCallOrder[1]).toBeLessThan(removeRow.mock.invocationCallOrder[0]);
    expect(mock.db.photos).toEqual({});
    expect(mock.db.wishes.map((w) => w.title)).not.toContain('Sofa');
  });

  it('finishes on the next try when the row stayed after its file was removed', async () => {
    const sofa = mock.db.wishes.find((w) => w.title === 'Sofa')!;
    const path = `${PEOPLE.owner.id}/sofa.jpg`;
    sofa.image_path = path;
    mock.db.photos[path] = 'file:///sofa.jpg';
    jest.spyOn(wishes, 'deleteWish').mockRejectedValueOnce(new ApiError('network'));
    await openWish('Sofa');
    await screen.findByRole('header', { name: 'Sofa' });

    await press('button', 'Delete wish');
    await press('button', 'Delete');

    expect(await screen.findByText(/No network/)).toBeOnTheScreen();
    expect(mock.db.photos).toEqual({});
    expect(mock.db.wishes).toContainEqual(expect.objectContaining({ image_path: path }));

    await press('button', 'Delete wish');
    await press('button', 'Delete');

    await waitFor(() => expect(screen).toHavePathname('/'));
    expect(mock.db.wishes.map((w) => w.title)).not.toContain('Sofa');
  });

  it('cannot be edited while it is being deleted', async () => {
    jest.spyOn(wishes, 'deleteWish').mockReturnValue(new Promise(() => {}));
    await openWish('Sofa');
    await screen.findByRole('header', { name: 'Sofa' });

    await press('button', 'Delete wish');
    await press('button', 'Delete');

    expect(await screen.findByRole('button', { name: 'Deleting…' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Edit' })).toBeDisabled();
  });
});

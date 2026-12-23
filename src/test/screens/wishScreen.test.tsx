import { screen } from 'expo-router/testing-library';
import { Linking } from 'react-native';

import { mock } from '@/lib/api/mock/server';
import { i18n } from '@/lib/i18n';

import { freshApp, openApp, press, seededId } from '../helpers/setupScreens';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({ getPendingResultAsync: jest.fn(async () => null) }));

const openWish = (title: string) => openApp(`/wish/${seededId(title)}`);

describe('a wish of mine', () => {
  beforeAll(() => i18n.changeLanguage('en'));
  beforeEach(freshApp);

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
});

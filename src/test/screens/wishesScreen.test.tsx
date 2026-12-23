import { fireEvent, screen } from 'expo-router/testing-library';
import { StyleSheet, type ScaledSize, type ViewStyle } from 'react-native';

import { mock } from '@/lib/api/mock/server';
import * as reservations from '@/lib/api/reservations';
import * as wishesApi from '@/lib/api/wishes';
import { i18n } from '@/lib/i18n';

import { freshApp, listId, openApp, press, seededId } from '../helpers/setupScreens';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({ getPendingResultAsync: jest.fn(async () => null) }));

// The module behind `useWindowDimensions`, to stand in for a small screen.
const dimensions = jest.requireActual<{ default: () => ScaledSize }>(
  'react-native/Libraries/Utilities/useWindowDimensions',
);

const card = (name: RegExp) => screen.findByRole('button', { name });
/** Everything a person reads or hears on the screen. */
const words = () =>
  screen.container
    .queryAll(() => true)
    .flatMap((node) => [
      node.props.accessibilityLabel,
      ...node.children.filter((c) => typeof c === 'string'),
    ])
    .filter(Boolean);

describe('my wishes', () => {
  beforeAll(() => i18n.changeLanguage('en'));
  beforeEach(freshApp);
  afterEach(() => jest.restoreAllMocks());

  it('shows All with every wish of mine and who sees each', async () => {
    await openApp();

    expect(
      await card(/^Reading lamp, .*549.*, Example Lighting, Who can see this: Everyone$/),
    ).toBeOnTheScreen();
    expect(await card(/^Sofa, Who can see this: Only me$/)).toBeOnTheScreen();
    expect(await card(/^Headphones, .*Who can see this: Bo$/)).toBeOnTheScreen();
    expect(await card(/^Ceramic vase, .*Who can see this: Cleo$/)).toBeOnTheScreen();
    expect(await card(/^Coffee grinder, .*Anyone with the link$/)).toBeOnTheScreen();
    expect(await card(/^Journal, Who can see this: Only me$/)).toBeOnTheScreen();
    expect(screen.getByText('Not shared, but others can see some wishes')).toBeOnTheScreen();
    expect(screen.queryByText('Running shoes')).toBeNull();
  });

  it('puts the newest wish first', async () => {
    mock.db.wishes.find((w) => w.title === 'Sofa')!.created_at = '2026-12-20T12:00:00.000Z';
    await openApp();
    await card(/^Sofa,/);

    const cards = screen.getAllByRole('button', { name: /, Who can see this: / });
    expect(cards[0].props.accessibilityLabel).toMatch(/^Sofa,/);
  });

  it('filters by a category chip, with the sharing of that category', async () => {
    await openApp();
    await fireEvent.press(await card(/^Home decor$/));

    expect(await screen.findByText('Shared with Cleo')).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Home decor' })).toBeOnTheScreen();
    expect(screen.getByText('Ceramic vase')).toBeOnTheScreen();
    expect(screen.queryByText('Sofa')).toBeNull();

    await press('button', 'All');
    expect(await screen.findByText('Sofa')).toBeOnTheScreen();
  });

  it('writes out two chosen names and counts the rest', async () => {
    const owner = mock.userId!;
    const dan = mock.db.profiles.find((p) => p.display_name === 'Dan')!;
    mock.db.connections.push({ id: 'c', user_a: owner, user_b: dan.id, created_at: '' });
    for (const person_id of mock.db.profiles.map((p) => p.id).filter((id) => id !== owner)) {
      mock.db.wish_audience.push({ wish_id: seededId('Sofa'), person_id });
    }
    mock.db.wishes.find((w) => w.title === 'Sofa')!.audience = 'people';

    await openApp();

    expect(await card(/^Sofa, Who can see this: Bo, Cleo \+1$/)).toBeOnTheScreen();
  });

  it('opens a wish', async () => {
    await openApp();

    await fireEvent.press(await card(/^Sofa,/));

    expect(screen).toHavePathname(`/wish/${seededId('Sofa')}`);
  });

  it('opens Me from the avatar', async () => {
    await openApp();

    await fireEvent.press(await card(/^Me$/));

    expect(screen).toHavePathname('/me');
  });

  it('is loading until the wishes are there', async () => {
    jest.spyOn(wishesApi, 'fetchWishes').mockReturnValue(new Promise(() => {}));

    await openApp();

    expect(screen.getByRole('progressbar', { name: 'Loading' })).toBeOnTheScreen();
  });

  it('teaches the first wish when there is none', async () => {
    mock.db.wishes = [];
    await openApp();

    expect(await screen.findByRole('header', { name: 'Your first wish' })).toBeOnTheScreen();
    expect(screen.getByText('Ooh, I want one of those!')).toBeOnTheScreen();
    await press('button', 'Snap something');
    expect(screen).toHavePathname('/add');
  });

  it('says a category is empty', async () => {
    mock.db.list_items = [];
    await openApp(`/?category=${listId('Christmas')}`);

    expect(await screen.findByText('Nothing in this category yet.')).toBeOnTheScreen();
  });

  it('shows All in place of a category that is gone', async () => {
    await openApp(`/?category=00000000-0000-4000-8000-999999999999`);

    expect(await screen.findByRole('header', { name: 'All' })).toBeOnTheScreen();
    expect(await screen.findByText('Sofa')).toBeOnTheScreen();
  });

  it('says what went wrong and tries again', async () => {
    mock.network = 'offline';
    await openApp();
    expect(await screen.findByText(/No network\. Check/)).toBeOnTheScreen();

    mock.network = 'online';
    await press('button', 'Try again');

    expect(await screen.findByText('Sofa')).toBeOnTheScreen();
  });

  it.each([
    ['offline', 'No network. Showing what was loaded before.'],
    ['failing', 'Something went wrong. Try again.'],
  ] as const)('keeps what was loaded when the next read is %s', async (network, note) => {
    await openApp();
    await fireEvent.press(await card(/^Sofa,/));
    await screen.findByRole('header', { name: 'Sofa' });
    await press('button', 'Back');

    mock.network = network;
    // Opening a wish seen before reads the lists again.
    await fireEvent.press(await card(/^Sofa,/));
    await press('button', 'Back');

    expect(await screen.findByText(note)).toBeOnTheScreen();
    expect(screen.getByText('Sofa')).toBeOnTheScreen();
  });

  it.each([
    [1, 2],
    [2, 1],
  ])('has the right number of columns at 360 dp and font scale %i', async (fontScale, expected) => {
    jest
      .spyOn(dimensions, 'default')
      .mockReturnValue({ width: 360, height: 800, scale: 1, fontScale });
    await openApp();
    await screen.findByText('Sofa');

    const [cell] = screen.getAllByTestId('wish-cell');
    const style: ViewStyle = StyleSheet.flatten(cell.props.style);
    expect(style.width).toBe(expected === 2 ? '48%' : '100%');
  });

  // The promise: the owner never learns that a wish is reserved.
  it('looks exactly the same to the owner of a reserved wish', async () => {
    const read = jest.spyOn(reservations, 'fetchReservations');
    const mine = jest.spyOn(reservations, 'fetchMyReservations');
    expect(mock.db.reservations.map((r) => r.wish_id)).toContain(seededId('Cookbook'));
    const see = async () => {
      const app = await openApp();
      await card(/^Cookbook, .*Everyone$/);
      const grid = words();
      await fireEvent.press(await card(/^Cookbook/));
      await screen.findByText(/Categories: Christmas/);
      await screen.findByLabelText(/^Who can see this: /);
      const wish = words();
      await app.unmount();
      return { grid, wish };
    };

    const reserved = await see();
    mock.db.reservations = [];
    const free = await see();

    expect(reserved).toEqual(free);
    expect(read).not.toHaveBeenCalled();
    expect(mine).not.toHaveBeenCalled();
  });
});

// "Reserved": what I am buying for others.
import { act } from '@testing-library/react-native';
import { fireEvent, screen } from 'expo-router/testing-library';
import { Linking } from 'react-native';

import { PEOPLE } from '@/lib/api/mock/seed';
import { mock } from '@/lib/api/mock/server';
import * as reservations from '@/lib/api/reservations';
import { i18n } from '@/lib/i18n';

import { button, openAs, words } from '../helpers/screenQueries';
import { freshApp, press, seededId } from '../helpers/setupScreens';
import { holdNextRead } from '../helpers/slowReads';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({ getPendingResultAsync: jest.fn(async () => null) }));

const { owner, contact } = PEOPLE;

beforeAll(() => i18n.changeLanguage('en'));
beforeEach(freshApp);
afterEach(() => jest.restoreAllMocks());

describe('Reserved', () => {
  it('shows what I am buying, by person', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    mock.db.reservations.push({
      wish_id: seededId('Reading lamp'),
      reserved_by: contact.id,
      created_at: '',
    });
    await openAs(contact, '/reserved');

    expect(await screen.findByText('Cookbook')).toBeOnTheScreen();
    expect(screen.getByText('Reading lamp')).toBeOnTheScreen();
    expect(button('Anna')).toBeOnTheScreen();
    expect(screen.getByText(/249/)).toBeOnTheScreen();
    expect(words()).not.toContain('Board game');

    await fireEvent.press(button('Open in shop: Reading lamp'));
    expect(open).toHaveBeenCalledWith('https://example.com/reading-lamp');
  });

  it('puts the people in order of their names', async () => {
    // Anna already buys Bo's board game. Cleo's comes first in the store.
    mock.db.reservations.unshift({
      wish_id: seededId('Watering can'),
      reserved_by: owner.id,
      created_at: '',
    });
    await openAs(owner, '/reserved');
    await screen.findByText('Watering can');

    const lines = words().split('\n');
    expect(lines.indexOf('Bo')).toBeLessThan(lines.indexOf('Cleo'));
  });

  it('never shows the owner what is reserved of theirs, only what they buy', async () => {
    await openAs(owner, '/reserved');

    expect(await screen.findByText('Board game')).toBeOnTheScreen();
    expect(words()).not.toContain('Cookbook');
  });

  it('says so when there is nothing, also after a wish is taken back', async () => {
    mock.db.wishes.find((w) => w.title === 'Cookbook')!.audience = 'only_me';
    await openAs(contact, '/reserved');

    expect(await screen.findByText('Nothing reserved yet.')).toBeOnTheScreen();
    expect(words()).not.toContain('Cookbook');
  });

  it('shows loading, then an error with "Try again"', async () => {
    const read = holdNextRead(reservations, 'fetchMyReservations');
    await openAs(contact, '/reserved');
    expect(screen.getByRole('progressbar')).toBeOnTheScreen();

    mock.network = 'offline';
    await act(() => read.arrive());
    expect(
      await screen.findByText('No network. Check the connection and try again.'),
    ).toBeOnTheScreen();

    mock.network = 'online';
    await press('button', 'Try again');
    expect(await screen.findByText('Cookbook')).toBeOnTheScreen();
  });

  it('leads to the person', async () => {
    await openAs(contact, '/reserved');
    await screen.findByText('Cookbook');

    await press('button', 'Anna');

    expect(await screen.findByText("You're buying it")).toBeOnTheScreen();
  });
});

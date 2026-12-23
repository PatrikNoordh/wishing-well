// "People": my contacts and my open invites.
import { act } from '@testing-library/react-native';
import { screen } from 'expo-router/testing-library';

import * as connections from '@/lib/api/connections';
import { PEOPLE } from '@/lib/api/mock/seed';
import { mock } from '@/lib/api/mock/server';
import { i18n } from '@/lib/i18n';

import { button, openAs, words } from '../helpers/screenQueries';
import { freshApp, press } from '../helpers/setupScreens';
import { holdNextRead } from '../helpers/slowReads';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({ getPendingResultAsync: jest.fn(async () => null) }));

const { owner, contact, stranger } = PEOPLE;

beforeAll(() => i18n.changeLanguage('en'));
beforeEach(freshApp);
afterEach(() => jest.restoreAllMocks());

describe('People', () => {
  it('lists my contacts and my open invites', async () => {
    await openAs(owner, '/people');

    expect(await screen.findByRole('button', { name: /^Bo, Birthday/ })).toBeOnTheScreen();
    expect(button('Cleo')).toBeOnTheScreen();
    expect(screen.getByText('Invite link')).toBeOnTheScreen();
    expect(screen.getByText(/^Valid until /)).toBeOnTheScreen();
    expect(words()).not.toContain('Dan');

    await press('button', 'Cleo');
    expect(await screen.findByRole('header', { name: 'Cleo' })).toBeOnTheScreen();
  });

  it('leaves out an invite that has expired', async () => {
    mock.db.invites.forEach((invite) => (invite.expires_at = '2020-01-01T00:00:00.000Z'));
    await openAs(owner, '/people');

    expect(await screen.findByRole('button', { name: 'Cleo' })).toBeOnTheScreen();
    expect(screen.queryByText('Invite link')).toBeNull();
  });

  it('says when a birthday is today', async () => {
    const today = new Date();
    const pad = (part: number) => String(part).padStart(2, '0');
    mock.db.profiles.find((p) => p.id === contact.id)!.birthday =
      `1992-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
    await openAs(owner, '/people');

    expect(await screen.findByRole('button', { name: 'Bo, Birthday today' })).toBeOnTheScreen();
  });

  it('says so when there is no one', async () => {
    await openAs(stranger, '/people');

    expect(await screen.findByText('No contacts yet.')).toBeOnTheScreen();
  });

  it('shows loading, then an error with "Try again"', async () => {
    const read = holdNextRead(connections, 'fetchContacts');
    await openAs(owner, '/people');
    expect(screen.getByRole('progressbar')).toBeOnTheScreen();

    mock.network = 'offline';
    await act(() => read.arrive());
    expect(
      await screen.findByText('No network. Check the connection and try again.'),
    ).toBeOnTheScreen();

    mock.network = 'online';
    await press('button', 'Try again');
    expect(await screen.findByRole('button', { name: 'Cleo' })).toBeOnTheScreen();
  });
});

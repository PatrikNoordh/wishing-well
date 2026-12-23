// An invite, opened by someone who can accept it and by those who cannot.
import { act } from '@testing-library/react-native';
import { screen } from 'expo-router/testing-library';

import { PEOPLE, SEED_CODES } from '@/lib/api/mock/seed';
import { mock } from '@/lib/api/mock/server';
import * as previewApi from '@/lib/api/previewInvite';
import { i18n } from '@/lib/i18n';

import { button, openAs } from '../helpers/screenQueries';
import { freshApp, press } from '../helpers/setupScreens';
import { holdNextRead } from '../helpers/slowReads';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({ getPendingResultAsync: jest.fn(async () => null) }));

const { owner, contact, stranger } = PEOPLE;

beforeAll(() => i18n.changeLanguage('en'));
beforeEach(freshApp);
afterEach(() => jest.restoreAllMocks());

describe('an invite', () => {
  const fromAnna = `/invite/${SEED_CODES.inviteFromOwner}`;
  const dead = 'This invite no longer works. Ask for a new one.';

  it('says who it is from, and "Accept" makes the two contacts', async () => {
    await openAs(stranger, fromAnna);
    expect(await screen.findByText('Anna wants to add you as a contact.')).toBeOnTheScreen();

    await press('button', 'Accept');

    expect(await screen.findByText("You're now contacts.")).toBeOnTheScreen();
    expect(screen.getByText('Anna chooses what you get to see.')).toBeOnTheScreen();
    await press('button', 'Done');
    expect(await screen.findByRole('button', { name: /^Anna/ })).toBeOnTheScreen();
  });

  it('"Not now" leaves without accepting', async () => {
    await openAs(stranger, fromAnna);
    await screen.findByText('Anna wants to add you as a contact.');

    await press('button', 'Not now');

    expect(await screen.findByRole('header', { name: 'All' })).toBeOnTheScreen();
    expect(mock.db.invites.every((invite) => invite.accepted_at === null)).toBe(true);
  });

  it.each([
    ['their own', owner, 'This is your own invite.'],
    ['someone already a contact', contact, 'You are already contacts.'],
  ])('tells %s why not', async (_name, person, message) => {
    await openAs(person, fromAnna);
    await screen.findByText('Anna wants to add you as a contact.');

    await press('button', 'Accept');

    expect(await screen.findByText(message)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Accept' })).toBeNull();
  });

  it('says when it was used while the screen was open', async () => {
    await openAs(stranger, fromAnna);
    await screen.findByText('Anna wants to add you as a contact.');
    mock.db.invites[0].accepted_at = '2026-12-01T12:00:00.000Z';

    await press('button', 'Accept');

    expect(await screen.findByText('This invite has already been used.')).toBeOnTheScreen();
  });

  it.each([
    ['a code nobody has', `/invite/${'0'.repeat(32)}`],
    ['no code at all', '/invite/nonsense'],
  ])('says it no longer works for %s', async (_name, url) => {
    await openAs(stranger, url);

    expect(await screen.findByText(dead)).toBeOnTheScreen();
  });

  it('keeps the question when "Accept" gets no network', async () => {
    await openAs(stranger, fromAnna);
    await screen.findByText('Anna wants to add you as a contact.');
    mock.network = 'offline';

    await press('button', 'Accept');

    expect(
      await screen.findByText('No network. Check the connection and try again.'),
    ).toBeOnTheScreen();
    expect(button('Accept')).toBeEnabled();
  });

  it('shows loading, then an error with "Try again"', async () => {
    const read = holdNextRead(previewApi, 'previewInvite');
    await openAs(stranger, fromAnna);
    expect(screen.getByRole('progressbar')).toBeOnTheScreen();

    mock.network = 'failing';
    await act(() => read.arrive());
    expect(await screen.findByText('Something went wrong. Try again.')).toBeOnTheScreen();

    mock.network = 'online';
    await press('button', 'Try again');
    expect(await screen.findByText('Anna wants to add you as a contact.')).toBeOnTheScreen();
  });
});

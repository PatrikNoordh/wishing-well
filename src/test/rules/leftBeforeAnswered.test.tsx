// A save or a delete that fails after its screen is gone is still told, to the person who made it
// and nobody else.
import { act, fireEvent, screen } from 'expo-router/testing-library';

import { mock } from '@/lib/api/mock/server';
import { i18n } from '@/lib/i18n';

import { freshApp, openApp, press, seededId } from '../helpers/setupScreens';
import { myWishes, signIn } from '../helpers/signInSteps';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({ getPendingResultAsync: jest.fn(async () => null) }));

const DELAY_MS = 200;
const SLOW_MS = 60_000;
const NOT_SAVED = 'Your changes to “Sofa” could not be saved.';
const NOT_DELETED = '“Sofa” could not be deleted.';
const settle = () => act(() => jest.advanceTimersByTimeAsync(DELAY_MS * 3));
const told = () => screen.queryByText(/could not be/);

async function openSofa() {
  await openApp(`/wish/${seededId('Sofa')}`);
  await screen.findByRole('header', { name: 'Sofa' });
}

/** "Save" on a changed title, with the answer still to come. */
async function startSaving(delayMs = DELAY_MS) {
  await openSofa();
  await press('button', 'Edit');
  await screen.findByRole('header', { name: 'Edit wish' });
  await fireEvent.changeText(screen.getByLabelText('Title'), 'Armchair');
  mock.delayMs = delayMs;
  mock.network = 'offline';
  await press('button', 'Save');
}

async function startDeleting(delayMs = DELAY_MS) {
  await openSofa();
  await press('button', 'Delete wish');
  mock.delayMs = delayMs;
  mock.network = 'offline';
  await press('button', 'Delete');
}

describe('a write that fails', () => {
  beforeAll(() => i18n.changeLanguage('en'));
  beforeEach(freshApp);

  it('is told after its form is left', async () => {
    await startSaving();
    await press('button', 'Back');
    expect(told()).toBeNull();

    await settle();

    expect(screen.getByText(NOT_SAVED)).toBeOnTheScreen();
  });

  it('is told after a delete is left', async () => {
    await startDeleting();
    await press('button', 'Back');

    await settle();

    expect(screen.getByText(NOT_DELETED)).toBeOnTheScreen();
  });

  it.each([
    ['save', startSaving, NOT_SAVED],
    ['delete', startDeleting, NOT_DELETED],
  ])('is shown only in its place while the person is still there: %s', async (_c, start, line) => {
    await start();

    await settle();

    expect(screen.getAllByText(/No network/)).not.toHaveLength(0);
    expect(screen.queryByText(line)).toBeNull();
  });

  // Long enough that the answer is still out after a log out and a new sign-in.
  describe.each([
    ['save', startSaving],
    ['delete', startDeleting],
  ])('never follows into another session: %s', (_case, start) => {
    it.each(['anna@example.com', 'bo@example.com'])('of %s', async (address) => {
      await start(SLOW_MS);
      await press('button', 'Back');
      mock.delayMs = 0;
      mock.network = 'online';
      // From a form, "Back" leads to the wish, and once more to the tabs.
      if (!screen.queryByRole('tab', { name: 'Me' })) await press('button', 'Back');
      await press('tab', 'Me');
      await press('button', 'Log out');
      await screen.findByRole('button', { name: 'Send code' });
      await signIn(address);
      await myWishes();

      await act(() => jest.advanceTimersByTimeAsync(SLOW_MS));

      expect(told()).toBeNull();
    });
  });
});

describe('a delete that goes well after its screen is left', () => {
  beforeAll(() => i18n.changeLanguage('en'));
  beforeEach(freshApp);

  it('says nothing and takes the person nowhere', async () => {
    await openApp();
    await fireEvent.press(await screen.findByRole('button', { name: /^Sofa/ }));
    await screen.findByRole('header', { name: 'Sofa' });
    await press('button', 'Delete wish');
    mock.delayMs = DELAY_MS;
    await press('button', 'Delete');
    await press('button', 'Back');
    await press('tab', 'Me');

    await settle();

    expect(screen).toHavePathname('/me');
    expect(told()).toBeNull();
  });
});

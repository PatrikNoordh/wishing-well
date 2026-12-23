// What a slow network leaves room for: typing on, pressing twice, going elsewhere and signing
// out while a write is on its way.
import { act, fireEvent } from '@testing-library/react-native';
import { router, type Href } from 'expo-router';
import { screen } from 'expo-router/testing-library';

import { SEED_CODES, PEOPLE } from '@/lib/api/mock/seed';
import { mock } from '@/lib/api/mock/server';
import * as photos from '@/lib/api/photos';
import { setSessionUserId } from '@/lib/api/session';
import * as wishes from '@/lib/api/wishes';
import { i18n } from '@/lib/i18n';

import { freshApp, openApp, press, seededId } from '../helpers/setupScreens';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({
  getPendingResultAsync: jest.fn(async () => null),
  requestCameraPermissionsAsync: jest.fn(async () => ({ granted: true })),
  launchCameraAsync: jest.fn(async () => ({
    canceled: false,
    assets: [{ uri: 'file:///camera.jpg' }],
  })),
}));
jest.mock('@/lib/preparePhoto', () => ({ preparePhoto: async () => 'file:///small.jpg' }));

const SLOW_MS = 5000;
const INVITE = `/invite/${SEED_CODES.inviteFromStranger}` as const;
const FIELDS = ['Title', 'Link', 'Price', 'Currency', 'Shop', 'Note'];

const go = (run: () => void) => act(async () => run());
const answered = () => act(() => jest.advanceTimersByTimeAsync(SLOW_MS * 2));
const type = (label: string, value: string) =>
  fireEvent.changeText(screen.getByLabelText(label), value);
const header = (name: string) => screen.findByRole('header', { name });
const stored = (title: string) => mock.db.wishes.find((w) => w.id === seededId(title));

/** Two presses before the screen is drawn again. */
const twice = (element: () => ReturnType<typeof screen.getByRole>, event = 'press') => {
  const target = element();
  return act(async () => {
    await fireEvent(target, event);
    await fireEvent(target, event);
  });
};
const button = (name: string) => () => screen.getByRole('button', { name });

/** "All", then a wish on top of it. */
async function openWish(title: string) {
  await openApp();
  await screen.findByRole('button', { name: /^Sofa/ });
  const id = seededId(title);
  await go(() => router.push(`/wish/${id}`));
  await header(title);
  return `/wish/${id}`;
}

async function openForm(title: string) {
  const path = await openWish(title);
  await press('button', 'Edit');
  await header('Edit wish');
  return path;
}

async function startSaving(network: 'online' | 'offline' = 'online') {
  const path = await openForm('Sofa');
  await type('Title', 'Armchair');
  mock.delayMs = SLOW_MS;
  mock.network = network;
  await press('button', 'Save');
  return path;
}

async function startDeleting(network: 'online' | 'offline' = 'online') {
  const path = await openWish('Sofa');
  await press('button', 'Delete wish');
  mock.delayMs = SLOW_MS;
  mock.network = network;
  await press('button', 'Delete');
  return path;
}

beforeAll(() => i18n.changeLanguage('en'));
beforeEach(() => {
  jest.restoreAllMocks();
  freshApp();
});

describe('while a form is being saved', () => {
  it('takes no more typing, so nothing is lost when it closes', async () => {
    await startSaving();

    FIELDS.forEach((label) => expect(screen.getByLabelText(label)).toBeDisabled());
  });

  it('takes typing again after a failure, and not during the next try', async () => {
    await startSaving('offline');
    await answered();
    FIELDS.forEach((label) => expect(screen.getByLabelText(label)).toBeEnabled());

    await press('button', 'Save');

    FIELDS.forEach((label) => expect(screen.getByLabelText(label)).toBeDisabled());
  });

  it('holds the new wish form the same way', async () => {
    await openApp();
    await press('button', 'Add a wish');
    await screen.findByText('Only you can see it now.');
    await type('Title', 'Kite');
    mock.delayMs = SLOW_MS;

    await press('button', 'Save');

    FIELDS.forEach((label) => expect(screen.getByLabelText(label)).toBeDisabled());
  });
});

describe('answered while another screen lies on top', () => {
  it.each([
    ['save', startSaving, (wish: string) => wish],
    ['delete', startDeleting, () => '/'],
  ])('a %s closes only its own screen, once that is in front again', async (_case, start, end) => {
    const wish = await start();
    await go(() => router.push(INVITE));

    await answered();
    expect(screen).toHavePathname(INVITE);

    await go(() => router.back());
    await answered();
    expect(screen).toHavePathname(end(wish));
  });

  it.each([
    ['save', startSaving, 'Your changes to “Sofa” could not be saved.'],
    ['delete', startDeleting, '“Sofa” could not be deleted.'],
  ])('a failed %s is told where the person is', async (_case, start, line) => {
    await start('offline');
    await go(() => router.push(INVITE));

    // Just past the answer: a toast does not stay.
    await act(() => jest.advanceTimersByTimeAsync(SLOW_MS + 100));

    expect(screen).toHavePathname(INVITE);
    expect(screen.getByText(line)).toBeOnTheScreen();
  });
});

describe('pressed twice before the screen is drawn again', () => {
  it('"Delete" deletes once and goes back once', async () => {
    await openWish('Cookbook');
    const sofa = `/wish/${seededId('Sofa')}`;
    await go(() => router.push(sofa as Href));
    await header('Sofa');
    await go(() => router.push(`/wish/${seededId('Headphones')}`));
    await header('Headphones');
    const remove = jest.spyOn(wishes, 'deleteWish');
    await press('button', 'Delete wish');

    await twice(button('Delete'));
    await answered();

    expect(remove).toHaveBeenCalledTimes(1);
    expect(screen).toHavePathname(sofa);
  });

  it('"Edit" opens one form', async () => {
    const wish = await openWish('Sofa');

    await twice(button('Edit'));
    await header('Edit wish');
    await press('button', 'Back');

    expect(screen).toHavePathname(wish);
    expect(screen.queryByRole('header', { name: 'Edit wish' })).toBeNull();
  });

  it.each([
    ['"Save"', button('Save'), 'press'],
    ['the keyboard\'s "done"', () => screen.getByLabelText('Title'), 'submitEditing'],
  ])('%s writes once', async (_case, element, event) => {
    await openForm('Sofa');
    await type('Title', 'Armchair');
    const write = jest.spyOn(wishes, 'updateWish');

    await twice(element, event);
    await answered();

    expect(write).toHaveBeenCalledTimes(1);
    expect(stored('Armchair')).toBeDefined();
  });

  it('"Discard" leaves one screen', async () => {
    const wish = await openForm('Sofa');
    await type('Title', 'Armchair');
    await press('button', 'Back');

    await twice(button('Discard'));
    await answered();

    expect(screen).toHavePathname(wish);
  });
});

describe('a delete whose session ends between the file and the row', () => {
  it('goes no further', async () => {
    const path = `${PEOPLE.owner.id}/sofa.jpg`;
    mock.db.wishes.find((w) => w.title === 'Sofa')!.image_path = path;
    mock.db.photos[path] = 'file:///sofa.jpg';
    const real = photos.deletePhoto;
    jest.spyOn(photos, 'deletePhoto').mockImplementationOnce(async (file) => {
      await real(file);
      setSessionUserId(null);
      setSessionUserId(PEOPLE.contact.id);
    });
    const remove = jest.spyOn(wishes, 'deleteWish');
    await openWish('Sofa');
    await press('button', 'Delete wish');

    await press('button', 'Delete');
    await answered();

    expect(remove).not.toHaveBeenCalled();
  });
});

describe('an address that turns to another wish', () => {
  it('has a failed save of the first told in a toast, as its form is gone', async () => {
    await startSaving('offline');

    await go(() => router.setParams({ id: seededId('Cookbook') }));
    // Just past the answer: a toast does not stay.
    await act(() => jest.advanceTimersByTimeAsync(SLOW_MS + 100));

    expect(screen.getByText('Your changes to “Sofa” could not be saved.')).toBeOnTheScreen();
  });

  it('gives its form that wish', async () => {
    await openForm('Sofa');
    await type('Title', 'Armchair');

    await go(() => router.setParams({ id: seededId('Cookbook') }));
    await answered();

    expect(screen.getByLabelText('Title').props.value).toBe('Cookbook');
  });

  it('is not left for a delete of the first', async () => {
    await startDeleting();
    const other = seededId('Cookbook');

    await go(() => router.setParams({ id: other }));
    await answered();

    expect(screen).toHavePathname(`/wish/${other}`);
  });
});

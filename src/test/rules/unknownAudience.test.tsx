// The app never says who sees a wish when it does not know, and never calls unknown "private".
import type { QueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { act, screen, waitFor } from 'expo-router/testing-library';

import * as connections from '@/lib/api/connections';
import { ApiError } from '@/lib/api/errors';
import * as listItems from '@/lib/api/listItems';
import { mock } from '@/lib/api/mock/server';
import * as wishes from '@/lib/api/wishes';
import { i18n } from '@/lib/i18n';

import { freshApp, listId, openApp, press, seededId } from '../helpers/setupScreens';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(async () => ({ granted: true })),
  launchCameraAsync: jest.fn(async () => ({
    canceled: false,
    assets: [{ uri: 'file:///camera.jpg' }],
  })),
  getPendingResultAsync: jest.fn(async () => null),
}));
jest.mock('@/lib/preparePhoto', () => ({ preparePhoto: async () => 'file:///small.jpg' }));

// The mock from setup.ts, so the client the app makes can be kept.
const queryClients = jest.requireMock<{ createQueryClient: () => QueryClient }>(
  '@/lib/queryClient',
);

const never = () => new Promise<never>(() => {});
const offline = () => Promise.reject(new ApiError('network'));

// Every label and line that says who sees something, whether it knows or not.
const said = () =>
  screen.container
    .queryAll(() => true)
    .flatMap((node) => [
      node.props.accessibilityLabel,
      ...node.children.filter((child) => typeof child === 'string'),
    ])
    .filter((text): text is string => typeof text === 'string')
    .join('\n');

const CLAIM =
  /Who can see this: (?!Checking|Not known)|Only you can see|Shared with|Not shared|you save,|will see it\.|stays private/;

let client: QueryClient;
const reread = () => act(() => void client.invalidateQueries());

const PLACES = {
  'the cards and the list header': {
    url: () => '/',
    known: /Not shared, but others can see some wishes/,
    wishRead: 'fetchWishes' as const,
  },
  'a wish': {
    url: () => `/wish/${seededId('Sofa')}`,
    known: /Who can see this: Only me/,
    wishRead: 'fetchWish' as const,
  },
  'the form after a photo': {
    url: () => '/add',
    known: /Who can see this: Only me/,
    wishRead: 'fetchWish' as const,
  },
};

describe.each(Object.entries(PLACES))('who sees it, on %s', (_name, place) => {
  beforeAll(() => i18n.changeLanguage('en'));
  beforeEach(() => {
    freshApp();
    const create = queryClients.createQueryClient;
    jest.spyOn(queryClients, 'createQueryClient').mockImplementation(() => {
      client = create();
      return client;
    });
  });
  afterEach(() => jest.restoreAllMocks());

  const openKnown = async () => {
    await openApp(place.url());
    await waitFor(() => expect(said()).toMatch(place.known));
  };

  it('is checking while a first read is on its way', async () => {
    jest.spyOn(connections, 'fetchContacts').mockImplementation(never);
    await openApp(place.url());

    await waitFor(() => expect(said()).toMatch(/Checking/));
    expect(said()).not.toMatch(CLAIM);
  });

  it('is not known when a first read fails', async () => {
    jest.spyOn(connections, 'fetchContacts').mockImplementation(offline);
    await openApp(place.url());

    await waitFor(() => expect(said()).toMatch(/Not known|not known/));
    expect(said()).not.toMatch(CLAIM);
    expect(screen.getAllByRole('button', { name: 'Try again' }).length).toBeGreaterThan(0);
  });

  it('is checking while it is read again', async () => {
    await openKnown();
    jest.spyOn(listItems, 'fetchListItems').mockImplementation(never);

    await reread();

    await waitFor(() => expect(said()).toMatch(/Checking/));
    expect(said()).not.toMatch(CLAIM);
  });

  it.each([
    ['the categories of the wishes', () => jest.spyOn(listItems, 'fetchListItems')],
    ['the wish itself', () => jest.spyOn(wishes, place.wishRead)],
  ])('is not known when reading %s again fails, and can be retried', async (_read, spy) => {
    await openKnown();
    const failing = spy().mockImplementation(offline);

    await reread();

    await waitFor(() => expect(said()).toMatch(/Not known|not known/));
    expect(said()).not.toMatch(CLAIM);

    failing.mockRestore();
    await press('button', 'Try again');
    await waitFor(() => expect(said()).toMatch(place.known));
  });

  it('is not known without network, with what was read before still there', async () => {
    await openKnown();
    mock.network = 'offline';

    await reread();

    await waitFor(() => expect(said()).toMatch(/Not known|not known/));
    expect(said()).not.toMatch(CLAIM);
  });
});

describe('a category write that is not yet answered', () => {
  beforeAll(() => i18n.changeLanguage('en'));
  beforeEach(freshApp);
  afterEach(() => jest.restoreAllMocks());

  it('leaves who sees the wishes unknown', async () => {
    jest.spyOn(listItems, 'addListItem').mockImplementation(never);
    await openApp(`/?category=${listId('Christmas')}`);
    await waitFor(() => expect(said()).toMatch(/Shared with all your contacts/));

    await press('button', 'Add a wish');
    await waitFor(() => expect(ImagePicker.launchCameraAsync).toHaveBeenCalled());
    await waitFor(() => expect(listItems.addListItem).toHaveBeenCalled());
    await press('button', 'Back');

    await waitFor(() => expect(said()).toMatch(/Checking/));
    expect(said()).not.toMatch(CLAIM);
  });
});

// Always up to date: what is on screen is read again on coming back to the app or to a tab, and
// on pulling it down. It disturbs nothing typed or tapped, wipes nothing when it fails, and
// keeps nothing that is known to be lost.
import { act } from '@testing-library/react-native';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { fireEvent, screen } from 'expo-router/testing-library';
import { Share } from 'react-native';

import * as photos from '@/lib/api/photos';
import { ApiError } from '@/lib/api/errors';
import { PEOPLE, SEED_CODES } from '@/lib/api/mock/seed';
import * as server from '@/lib/api/mock/server';
import { mock } from '@/lib/api/mock/server';
import * as contactsApi from '@/lib/api/connections';
import { newId } from '@/lib/api/mock/db';
import * as openListLinkApi from '@/lib/api/openListLink';
import * as profilesApi from '@/lib/api/profiles';
import * as reservationsApi from '@/lib/api/reservations';
import { regenerateListLink } from '@/lib/api/regenerateListLink';
import * as wishesApi from '@/lib/api/wishes';
import { i18n } from '@/lib/i18n';
import { preparePhoto } from '@/lib/preparePhoto';

import { comeBack, pull, toBack, toFront } from '../helpers/appState';
import { button, openAs, words } from '../helpers/screenQueries';
import { freshApp, listId, press, pressSave, seededId } from '../helpers/setupScreens';
import { holdNextRead } from '../helpers/slowReads';
import { settle } from '../helpers/twoPhones';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({
  getPendingResultAsync: jest.fn(async () => null),
  requestCameraPermissionsAsync: jest.fn(async () => ({ granted: true })),
  getCameraPermissionsAsync: jest.fn(async () => ({ granted: true })),
  launchCameraAsync: jest.fn(),
}));
jest.mock('@/lib/preparePhoto', () => ({ preparePhoto: jest.fn() }));

const { owner, contact: bo, otherContact: cleo, stranger: dan } = PEOPLE;
const HIDDEN = { includeHiddenElements: true };
const offline = 'No network. Showing what was loaded before.';
const gone = 'This person cannot be shown.';
const deadLink = 'This link no longer works. Ask for a new one.';

beforeAll(() => i18n.changeLanguage('en'));
beforeEach(freshApp);
afterEach(() => jest.restoreAllMocks());

const open = async (person: { id: string }, url: string) => {
  await openAs(person, url);
  await settle();
};
const list = (title: string) => mock.db.lists.find((l) => l.title === title)!;
const mainOf = (id: string) => mock.db.lists.find((l) => l.owner_id === id && l.is_main)!;
const drop = <T,>(rows: T[], gonesWhen: (row: T) => boolean) =>
  rows.splice(0, rows.length, ...rows.filter((row) => !gonesWhen(row)));
const endContact = (id: string) => {
  drop(mock.db.connections, (c) => c.user_a === id || c.user_b === id);
};
const see = (title: string) => screen.queryByText(title);
const tap = async (name: string | RegExp) => {
  await fireEvent.press(screen.getByRole('button', { name }));
  await settle();
};
const radio = (name: RegExp) => screen.getByRole('radio', { name });
const box = (name: string) => screen.getByRole('checkbox', { name });
const type = (label: string, text: string) =>
  fireEvent.changeText(screen.getByLabelText(label), text);

// The two ways to ask for what is new while a screen is open.
const WAYS = [
  ['coming back to the app', (meanwhile: () => unknown) => comeBack(meanwhile)],
  [
    'pulling the screen down',
    async (meanwhile: () => unknown) => {
      await act(async () => void (await meanwhile()));
      await pull();
    },
  ],
] as const;

describe.each(WAYS)('after %s', (_name, refresh) => {
  it('a share taken back is gone from the open page', async () => {
    await open(bo, `/person/${owner.id}`);
    expect(see('Cookbook')).toBeOnTheScreen();

    await refresh(() => (list('Christmas').share = 'private'));

    expect(see('Cookbook')).toBeNull();
    // Chosen for Bo by name, so it stays.
    expect(see('Headphones')).toBeOnTheScreen();
  });

  it('an ended contact shows nothing of the person', async () => {
    await open(bo, `/person/${owner.id}`);

    await refresh(() => endContact(bo.id));

    expect(screen.getByText(gone)).toBeOnTheScreen();
    expect(words()).not.toMatch(/Anna|Cookbook|Headphones/);
  });

  it('a block shows nothing of the person, and does not say why', async () => {
    await open(bo, `/person/${owner.id}`);

    await refresh(() =>
      mock.db.blocks.push({ blocker_id: owner.id, blocked_id: bo.id, created_at: '' }),
    );

    expect(screen.getByText(gone)).toBeOnTheScreen();
    expect(words()).not.toMatch(/Anna|Cookbook|block/i);
  });

  it('a replaced link shows nothing of the list', async () => {
    await open(dan, `/l/${SEED_CODES.birthdayLink}`);
    expect(see('Coffee grinder')).toBeOnTheScreen();

    await refresh(async () => {
      mock.userId = owner.id;
      await regenerateListLink(list('Birthday').id);
      mock.userId = dan.id;
    });

    expect(screen.getByText(deadLink)).toBeOnTheScreen();
    expect(words()).not.toMatch(/Anna|Coffee grinder|Birthday/);
  });

  it('a newly shared wish is there', async () => {
    await open(bo, `/person/${owner.id}`);
    expect(see('Sofa')).toBeNull();

    await refresh(() => (mainOf(owner.id).share = 'contacts'));

    expect(see('Sofa')).toBeOnTheScreen();
  });

  it('nothing is wiped when the reads fail, and it is said that they did', async () => {
    await open(bo, `/person/${owner.id}`);

    await refresh(() => (mock.network = 'offline'));

    expect(see('Cookbook')).toBeOnTheScreen();
    expect(screen.getByText(offline)).toBeOnTheScreen();
    expect(screen.queryByText(gone)).toBeNull();
  });

  it('a person known to be lost is not shown, though another read fails', async () => {
    await open(bo, `/person/${owner.id}`);

    await refresh(() => {
      endContact(bo.id);
      jest.spyOn(wishesApi, 'fetchWishes').mockRejectedValue(new ApiError('network'));
    });

    expect(words()).not.toMatch(/Anna|Cookbook|Headphones/);
  });

  it('the owner still learns nothing of a reservation', async () => {
    await open(owner, '/');
    const before = words();

    await refresh(() =>
      mock.db.reservations.push({
        wish_id: seededId('Ceramic vase'),
        reserved_by: cleo.id,
        created_at: '',
      }),
    );

    expect(words()).toBe(before);
    expect(words()).not.toMatch(/buying|I'll buy|got there/i);
  });
});

describe('a tab that is shown again', () => {
  const awayAndBack = async (tab: string, meanwhile: () => unknown) => {
    await press('tab', 'Me');
    await settle();
    await act(async () => void (await meanwhile()));
    await press('tab', tab);
    await settle();
  };

  it('People shows a contact who has gone, and one who has come', async () => {
    await open(owner, '/people');
    expect(button(/^Bo/)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /^Dan/ })).toBeNull();

    await awayAndBack('People', () => {
      endContact(bo.id);
      mock.db.connections.push({ id: newId(), user_a: owner.id, user_b: dan.id, created_at: '' });
    });

    expect(screen.queryByRole('button', { name: /^Bo/ })).toBeNull();
    expect(button(/^Dan/)).toBeOnTheScreen();
  });

  it('Reserved leaves out a wish taken back', async () => {
    await open(owner, '/reserved');
    expect(see('Board game')).toBeOnTheScreen();

    await awayAndBack('Reserved', () => (mainOf(bo.id).share = 'private'));

    expect(see('Board game')).toBeNull();
  });

  it('Wishes shows one added on another phone', async () => {
    await open(owner, '/');

    await awayAndBack('Wishes', () => {
      const sofa = mock.db.wishes.find((w) => w.title === 'Sofa')!;
      mock.db.wishes.push({ ...sofa, id: newId(), title: 'Armchair' });
    });

    expect(see('Armchair')).toBeOnTheScreen();
    expect(see('Sofa')).toBeOnTheScreen();
  });

  it('Me shows a name changed on another phone', async () => {
    await open(owner, '/me');

    await press('tab', 'People');
    await settle();
    mock.db.profiles.find((p) => p.id === owner.id)!.display_name = 'Annika';
    await press('tab', 'Me');
    await settle();

    expect(see('Annika')).toBeOnTheScreen();
  });

  it('a person’s page shows a share taken back while another screen lay over it', async () => {
    await open(bo, `/person/${owner.id}`);
    await act(async () => router.push('/blocked'));
    await settle();

    list('Christmas').share = 'private';
    await act(async () => router.back());
    await settle();

    expect(see('Cookbook')).toBeNull();
    expect(see('Headphones')).toBeOnTheScreen();
  });

  it('People keeps what it had when the reads fail', async () => {
    await open(owner, '/people');

    await awayAndBack('People', () => (mock.network = 'offline'));

    expect(button(/^Bo/)).toBeOnTheScreen();
    expect(screen.getByText(offline)).toBeOnTheScreen();
  });
});

// A pull asks anew, also when a read is on its way, and its spinner ends with the answer.
describe('pulling down while a read is on its way', () => {
  const spinning = () => screen.getByTestId('pull-to-refresh').props.refreshing;
  const gonePage = `/person/${owner.id}`;
  const SCREENS = [
    {
      screen: 'People',
      as: owner,
      url: '/people',
      api: contactsApi,
      name: 'fetchContacts',
      happen: () => endContact(bo.id),
      then: () => expect(screen.queryByRole('button', { name: /^Bo/ })).toBeNull(),
    },
    {
      screen: 'Reserved',
      as: owner,
      url: '/reserved',
      api: reservationsApi,
      name: 'fetchMyReservations',
      happen: () => (mainOf(bo.id).share = 'private'),
      then: () => expect(see('Board game')).toBeNull(),
    },
    {
      screen: 'a person who cannot be shown',
      as: dan,
      url: gonePage,
      api: profilesApi,
      name: 'fetchProfile',
      happen: () => {},
      then: () => expect(screen.getByText(gone)).toBeOnTheScreen(),
    },
  ];

  it.each(SCREENS)('on $screen', async ({ as, url, api, name, happen, then }) => {
    const read = holdNextRead(api, name);
    await openAs(as, url);
    await settle();
    await act(async () => read.arrive());
    await settle();
    expect(spinning()).toBe(false);
    // On its way, and never answered.
    read.holdAgain();
    await comeBack();
    const before = read.calls();
    read.holdAgain();

    await pull();

    expect(read.calls()).toBe(before + 1);
    expect(spinning()).toBe(true);
    happen();
    await act(async () => read.arrive());
    await settle();
    expect(spinning()).toBe(false);
    then();
  });
});

describe('a read already on its way', () => {
  it('is not made a second time by coming back', async () => {
    const read = holdNextRead(contactsApi, 'fetchContacts');
    await openAs(owner, '/people');
    await settle();
    await act(async () => read.arrive());
    await settle();
    read.holdAgain();
    await comeBack();
    const before = read.calls();

    await comeBack();

    expect(read.calls()).toBe(before);
  });

  it('is not made a second time by showing the tab again', async () => {
    const read = holdNextRead(contactsApi, 'fetchContacts');
    await openAs(owner, '/people');
    await settle();
    await act(async () => read.arrive());
    await settle();
    const away = async () => {
      await press('tab', 'Me');
      await press('tab', 'People');
      await settle();
    };
    read.holdAgain();
    await away();
    const before = read.calls();

    await away();

    expect(read.calls()).toBe(before);
  });
});

describe('nothing is read that nobody looks at', () => {
  it('not when the app goes to the back', async () => {
    const request = jest.spyOn(server, 'request');
    await open(owner, '/people');
    request.mockClear();

    await toBack();
    await settle();

    expect(request).not.toHaveBeenCalled();
    await toFront();
  });

  it('not of a person whose page has been left', async () => {
    const profile = jest.spyOn(profilesApi, 'fetchProfile');
    await open(owner, '/people');
    await tap(/^Bo/);
    await tap('Back');
    profile.mockClear();

    await pull();

    expect(profile.mock.calls.flat()).not.toContain(bo.id);
  });
});

describe('after "Log out"', () => {
  it('coming back to the app reads nothing', async () => {
    const request = jest.spyOn(server, 'request');
    await open(owner, '/me');
    request.mockClear();
    await comeBack();
    expect(request).toHaveBeenCalled();

    await tap('Log out');
    if (screen.queryByRole('button', { name: 'Log out' })) await tap('Log out');
    request.mockClear();
    await comeBack();

    expect(mock.userId).toBeNull();
    expect(request).not.toHaveBeenCalled();
  });
});

describe('"Only you can see this"', () => {
  it('is not said from what was read before, when reading again fails', async () => {
    await open(owner, `/?category=${listId('Present for Bo')}`);
    expect(words()).toContain('Only you can see this');

    await comeBack(() => (mock.network = 'offline'));

    expect(words()).not.toMatch(/Only you can see this|: Only me/);
  });
});

// The camera, the share sheet and another app send the app to the back and bring it back.
describe('coming back disturbs nothing', () => {
  it('"Share" keeps what was tapped, and "Done" saves it', async () => {
    await open(owner, `/?category=${listId('Home decor')}`);
    await tap('Share');
    await fireEvent.press(box('Bo'));

    await comeBack();

    expect(box('Bo')).toBeChecked();
    expect(box('Cleo')).toBeChecked();
    await tap('Done');
    expect(mock.db.list_shares.filter((r) => r.list_id === listId('Home decor'))).toHaveLength(2);
  });

  it('"Share" keeps the choice when reading again fails', async () => {
    await open(owner, `/?category=${listId('Christmas')}`);
    await tap('Share');
    await fireEvent.press(radio(/^Only me,/));

    await comeBack(() => (mock.network = 'offline'));
    expect(radio(/^Only me,/)).toBeChecked();

    await comeBack(() => (mock.network = 'online'));
    await tap('Done');
    expect(list('Christmas').share).toBe('private');
  });

  it('"Share" still refuses over a choice saved elsewhere meanwhile', async () => {
    await open(owner, `/?category=${listId('Christmas')}`);
    await tap('Share');
    await fireEvent.press(radio(/^Only me,/));

    await comeBack(() => (list('Christmas').share = 'people'));
    await tap('Done');

    expect(list('Christmas').share).toBe('people');
    expect(screen.getByText(/has changed since you looked/)).toBeOnTheScreen();
  });

  it('the question about the link stays up', async () => {
    await open(owner, `/?category=${listId('Birthday')}`);
    await tap('Share');
    await fireEvent.press(radio(/^Only me,/));
    await tap('Done');

    await comeBack();

    expect(screen.getByRole('header', { name: 'Stop sharing by link?' })).toBeOnTheScreen();
    expect(list('Birthday').share).toBe('link');
  });

  it('the share sheet of the phone leaves the link where it was', async () => {
    const send = jest.spyOn(Share, 'share').mockImplementation(async () => {
      await toBack();
      return { action: Share.sharedAction, activityType: undefined };
    });
    await open(owner, `/?category=${listId('Birthday')}`);
    await tap('Share');

    await tap('Share the link to “Birthday”');
    await toFront();

    expect(send).toHaveBeenCalledTimes(1);
    expect(screen.getByText(`wishingwell://l/${SEED_CODES.birthdayLink}`)).toBeOnTheScreen();
    expect(words()).not.toMatch(/not shared|could not/i);
  });

  it('"Who can see this?" keeps what was tapped', async () => {
    await open(owner, `/wish/${seededId('Cookbook')}`);
    await tap(/^Who can see this\?/);
    await fireEvent.press(radio(/^Only me,/));

    await comeBack();

    expect(radio(/^Only me,/)).toBeChecked();
    await tap('Done');
    expect(mock.db.wishes.find((w) => w.title === 'Cookbook')!.audience).toBe('only_me');
  });

  it.each(['online', 'offline'] as const)(
    '"Edit wish" keeps what was typed, %s',
    async (network) => {
      await open(owner, `/edit/${seededId('Cookbook')}`);
      await type('Title', 'Baking book');

      await comeBack(() => (mock.network = network));

      expect(screen.getByDisplayValue('Baking book')).toBeOnTheScreen();
    },
  );

  it('"New category" keeps what was typed', async () => {
    await open(owner, '/');
    await tap('New category');
    await type('Name', 'Kitchen things');

    await comeBack();

    expect(screen.getByDisplayValue('Kitchen things')).toBeOnTheScreen();
  });

  it('"Choose wishes" keeps what was ticked', async () => {
    await open(owner, `/?category=${listId('Christmas')}`);
    await tap('Choose wishes');
    await fireEvent.press(box('Sofa'));

    await comeBack();

    expect(box('Sofa')).toBeChecked();
  });

  it('a link pasted on People stays in its field', async () => {
    await open(owner, '/people');
    await type('A link someone sent you', 'wishingwell://l/abc');

    await comeBack(() => (mock.network = 'offline'));

    expect(screen.getByDisplayValue('wishingwell://l/abc')).toBeOnTheScreen();
  });

  it('a photo from the camera is saved, and the form keeps what was typed', async () => {
    let shoot: (result: ImagePicker.ImagePickerResult) => void = () => {};
    jest
      .mocked(ImagePicker.launchCameraAsync)
      .mockReturnValue(new Promise((resolve) => (shoot = resolve)));
    jest.mocked(preparePhoto).mockResolvedValue('file:///small.jpg');
    let arrive: () => void = () => {};
    const real = photos.uploadPhoto;
    const upload = jest.spyOn(photos, 'uploadPhoto').mockImplementationOnce(async (uri, path) => {
      await new Promise<void>((resolve) => (arrive = resolve));
      return real(uri, path);
    });
    await open(owner, '/');
    await act(async () => router.push('/add'));
    await settle();

    // The camera covers the app until the photo is taken.
    await toBack();
    const uri = 'file:///camera.jpg';
    await act(async () => shoot({ canceled: false, assets: [{ uri, width: 40, height: 30 }] }));
    await settle();
    await toFront();
    await type('Title', 'Blue mug');
    await comeBack();

    expect(screen.getByDisplayValue('Blue mug')).toBeOnTheScreen();
    expect(upload).toHaveBeenCalledTimes(1);
    await act(async () => arrive());
    await settle();
    await pressSave();
    await settle();

    const saved = mock.db.wishes.filter((w) => w.title === 'Blue mug');
    expect(saved).toHaveLength(1);
    expect(saved[0].image_path).not.toBeNull();
    expect(screen.queryByText('Blue mug', HIDDEN)).not.toBeNull();
  });

  it('the list of a link stays, and the link is not opened twice', async () => {
    const opening = jest.spyOn(openListLinkApi, 'openListLink');
    await open(dan, `/l/${SEED_CODES.birthdayLink}`);

    await comeBack();

    expect(see('Coffee grinder')).toBeOnTheScreen();
    expect(opening).toHaveBeenCalledTimes(1);
  });
});

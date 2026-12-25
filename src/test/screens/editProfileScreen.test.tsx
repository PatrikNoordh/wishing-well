// "Edit profile": changing my name and birthday under Me.
import { act } from '@testing-library/react-native';
import { onlineManager, QueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { fireEvent, screen, waitFor } from 'expo-router/testing-library';

import { ApiError } from '@/lib/api/errors';
import { PEOPLE } from '@/lib/api/mock/seed';
import { mock, setMockNetwork } from '@/lib/api/mock/server';
import * as profiles from '@/lib/api/profiles';
import { i18n } from '@/lib/i18n';
import { queryKeys } from '@/lib/queryKeys';

import { freshApp, openApp, press } from '../helpers/setupScreens';
import { signIn, type } from '../helpers/signInSteps';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({ getPendingResultAsync: jest.fn(async () => null) }));

beforeAll(() => i18n.changeLanguage('en'));
beforeEach(freshApp);
afterEach(() => jest.restoreAllMocks());

const me = () => mock.db.profiles.find((p) => p.id === PEOPLE.owner.id)!;

async function openForm() {
  await openApp('/me');
  await screen.findByText('Anna');
  await press('button', 'Edit profile');
  await screen.findByLabelText('Name');
}

const save = () => press('button', 'Save');
const savedAndBack = () => waitFor(() => expect(screen).toHavePathname('/me'));

describe('Edit profile', () => {
  it('opens with what the profile holds', async () => {
    await openForm();

    expect(screen.getByLabelText('Name').props.value).toBe('Anna');
    expect(screen.getByLabelText('Day').props.value).toBe('14');
    expect(screen.getByLabelText('Month').props.value).toBe('3');
    expect(screen.getByLabelText('Year (optional)').props.value).toBe('1992');
  });

  it('changes name and birthday, and shows both at once everywhere', async () => {
    await openForm();
    await type('Name', '  Zelda ');
    await type('Day', '2');
    await type('Year (optional)', '');
    // The read after the write is slow, and the new name does not wait for it.
    jest.spyOn(profiles, 'fetchProfile').mockReturnValue(new Promise(() => {}));

    await save();

    await savedAndBack();
    expect(await screen.findByText('Zelda')).toBeOnTheScreen();
    expect(screen.getByText('2 March')).toBeOnTheScreen();
    expect(me()).toMatchObject({ display_name: 'Zelda', birthday: '1904-03-02' });
    await press('tab', 'Wishes');
    // The header of "Wishes", and the card on "Me" behind it.
    expect(await screen.findAllByText('Z', { includeHiddenElements: true })).toHaveLength(2);
    expect(screen.queryByText('A', { includeHiddenElements: true })).toBeNull();
  });

  it('removes a birthday when the three fields are emptied', async () => {
    await openForm();
    for (const label of ['Day', 'Month', 'Year (optional)']) await type(label, '');

    await save();

    await savedAndBack();
    expect(await screen.findByText('No birthday added.')).toBeOnTheScreen();
    expect(me().birthday).toBeNull();
  });

  it.each([
    ['Name', ' ', 'Write your name.'],
    ['Name', 'anna@example.com', /not an email address/],
    ['Day', '42', /Write a day and a month that exist/],
    ['Year (optional)', '1800', /Check the year/],
  ])('has the rules of onboarding: %s "%s"', async (label, value, message) => {
    await openForm();
    const update = jest.spyOn(profiles, 'updateProfile');
    await type(label, value);

    await save();

    expect(screen.getByText(message)).toBeOnTheScreen();
    expect(update).not.toHaveBeenCalled();
    expect(screen).toHavePathname('/profile');
  });

  it('writes only what was changed, so a change from another phone stays', async () => {
    await openForm();
    me().birthday = '1990-01-01';
    const update = jest.spyOn(profiles, 'updateProfile');
    await type('Name', 'Ann');

    await save();

    await savedAndBack();
    expect(update.mock.calls).toEqual([[{ display_name: 'Ann' }]]);
    expect(me()).toMatchObject({ display_name: 'Ann', birthday: '1990-01-01' });
  });

  it('writes nothing when nothing was changed', async () => {
    await openForm();
    const update = jest.spyOn(profiles, 'updateProfile');

    await save();

    await savedAndBack();
    expect(update).not.toHaveBeenCalled();
  });

  it('asks before what was typed is thrown away', async () => {
    await openForm();
    await type('Name', 'Ann');

    await press('button', 'Back');

    expect(screen.getByRole('header', { name: 'Discard your changes?' })).toBeOnTheScreen();
    expect(screen.getByText(/does not save what you have typed/)).toBeOnTheScreen();
    await press('button', 'Discard');
    await savedAndBack();
    expect(me().display_name).toBe('Anna');
  });

  it.each([
    ['failing', 'Something went wrong. Try again.'],
    ['offline', 'No network. Check the connection and try again.'],
  ] as const)('keeps what is typed when the save fails: %s', async (network, message) => {
    await openForm();
    await type('Name', 'Ann');
    setMockNetwork(network);

    await save();

    expect(await screen.findByText(message)).toBeOnTheScreen();
    expect(screen.getByLabelText('Name').props.value).toBe('Ann');
    expect(screen.getByLabelText('Name').props.editable).toBe(true);
    // Said on the form, so not in a toast as well.
    expect(screen.queryByText('Your name and birthday could not be saved.')).toBeNull();
    // Leaving asks again.
    await press('button', 'Back');
    expect(screen.getByRole('header', { name: 'Discard your changes?' })).toBeOnTheScreen();
    await press('button', 'Cancel');
    setMockNetwork('online');
    await save();
    await savedAndBack();
    expect(me().display_name).toBe('Ann');
  });

  it('fails a press without network at once, and sends nothing later', async () => {
    await openForm();
    const update = jest.spyOn(profiles, 'updateProfile');
    await act(async () => onlineManager.setOnline(false));
    setMockNetwork('offline');
    await type('Name', 'Ann');

    await save();

    expect(
      await screen.findByText('No network. Check the connection and try again.'),
    ).toBeOnTheScreen();
    setMockNetwork('online');
    await act(async () => onlineManager.setOnline(true));
    await act(() => jest.advanceTimersByTimeAsync(1000));
    expect(update).toHaveBeenCalledTimes(1);
    expect(me().display_name).toBe('Anna');
  });

  it.each([
    ['as typed', 'Ann'],
    ['put back to what it was', 'Anna'],
  ])('saves well after an answer that was lost, with the name %s', async (_, name) => {
    await openForm();
    const real = profiles.updateProfile;
    jest.spyOn(profiles, 'updateProfile').mockImplementationOnce(async (changes) => {
      await real(changes);
      throw new ApiError('network');
    });
    await type('Name', 'Ann');
    await save();
    await screen.findByText('No network. Check the connection and try again.');
    expect(me().display_name).toBe('Ann');

    await type('Name', name);
    await save();

    await savedAndBack();
    expect(me().display_name).toBe(name);
    expect(await screen.findByText(name)).toBeOnTheScreen();
  });

  /** The next save goes through or not, and either way its answer never comes. */
  const nextSave = (outcome: 'lost' | 'not sent') => {
    const real = profiles.updateProfile;
    jest.spyOn(profiles, 'updateProfile').mockImplementationOnce(async (changes) => {
      if (outcome === 'lost') await real(changes);
      throw new ApiError('network');
    });
  };
  const failedSave = async (outcome: 'lost' | 'not sent') => {
    nextSave(outcome);
    await save();
    await screen.findByText('No network. Check the connection and try again.');
  };

  it('writes the old birthday back after a lost answer', async () => {
    await openForm();
    await type('Day', '2');
    await failedSave('lost');
    expect(me().birthday).toBe('1992-03-02');
    await type('Day', '14');

    await save();

    await savedAndBack();
    expect(me().birthday).toBe('1992-03-14');
  });

  it.each(['lost', 'not sent'] as const)(
    'writes both back when name and birthday were sent in different tries, the second %s',
    async (second) => {
      await openForm();
      await type('Name', 'Ann');
      await failedSave('lost');
      await type('Name', 'Anna');
      await type('Day', '2');
      await failedSave(second);
      await type('Day', '14');

      await save();

      await savedAndBack();
      expect(me()).toMatchObject({ display_name: 'Anna', birthday: '1992-03-14' });
    },
  );

  it.each(['lost', 'not sent'] as const)(
    'leaves a change from another phone alone when what was %s is put back',
    async (outcome) => {
      await openForm();
      await type('Day', '2');
      await failedSave(outcome);
      me().birthday = '1980-05-05';
      await type('Day', '14');
      await type('Name', 'Ann');

      await save();

      await savedAndBack();
      expect(me()).toMatchObject({ display_name: 'Ann', birthday: '1980-05-05' });
    },
  );

  it('writes nothing when what was never sent is put back', async () => {
    await openForm();
    await type('Day', '2');
    await failedSave('not sent');
    await type('Day', '14');
    const update = jest.spyOn(profiles, 'updateProfile');
    update.mockClear();

    await save();

    await savedAndBack();
    expect(update).not.toHaveBeenCalled();
  });

  it('keeps the form when what it has to read first cannot be read', async () => {
    await openForm();
    await type('Name', 'Ann');
    await failedSave('lost');
    await type('Name', 'Anna');
    setMockNetwork('offline');

    await save();
    await act(() => jest.advanceTimersByTimeAsync(100));

    expect(screen.getByText('No network. Check the connection and try again.')).toBeOnTheScreen();
    expect(screen.getByLabelText('Name').props.editable).toBe(true);
    expect(screen).toHavePathname('/profile');
    setMockNetwork('online');
    await save();
    await savedAndBack();
    expect(me().display_name).toBe('Anna');
  });

  it('writes nothing as whoever signed in while the profile was read first', async () => {
    await openForm();
    await type('Name', 'Ann');
    await failedSave('lost');
    await type('Name', 'Anna');
    const update = jest.spyOn(profiles, 'updateProfile');
    update.mockClear();
    mock.delayMs = 500;
    await save();
    await press('button', 'Back');

    await press('button', 'Log out');
    mock.delayMs = 0;
    await signIn('bo@example.com');
    await act(() => jest.advanceTimersByTimeAsync(1000));

    expect(update).not.toHaveBeenCalled();
    expect(mock.db.profiles.find((p) => p.id === PEOPLE.contact.id)!.display_name).toBe('Bo');
    expect(screen.queryByText('Your name and birthday could not be saved.')).toBeNull();
  });

  it('can be opened again while a save is on its way, and both changes stay', async () => {
    await openForm();
    mock.delayMs = 500;
    await type('Name', 'Ann');
    await save();
    await press('button', 'Back');
    await press('button', 'Edit profile');
    await type('Day', '2');

    await save();
    await act(() => jest.advanceTimersByTimeAsync(2000));

    await savedAndBack();
    expect(me()).toMatchObject({ display_name: 'Ann', birthday: '1992-03-02' });
    expect(await screen.findByText('Ann')).toBeOnTheScreen();
  });

  it('opens one form for two presses on "Edit profile"', async () => {
    await openApp('/me');
    const button = await screen.findByRole('button', { name: 'Edit profile' });

    await act(async () => {
      void fireEvent.press(button);
      void fireEvent.press(button);
    });
    await screen.findByLabelText('Name');
    await press('button', 'Back');

    expect(screen).toHavePathname('/me');
  });

  it('says why a birthday cannot be saved beside a name that holds an email address', async () => {
    me().display_name = 'anna@example.com';
    await openApp('/me');
    await screen.findByRole('button', { name: 'Edit profile' });
    await press('button', 'Edit profile');
    await screen.findByLabelText('Name');
    await type('Day', '2');

    await save();

    expect(screen.getByText(/Change your name to save/)).toBeOnTheScreen();
    expect(me().birthday).toBe('1992-03-14');
    // One typed here is told at the field only.
    await type('Name', 'ann@example.com');
    expect(screen.getByText(/not an email address/)).toBeOnTheScreen();
    expect(screen.queryByText(/Change your name to save/)).toBeNull();
    await type('Name', 'Anna');
    expect(screen.queryByText(/Change your name to save/)).toBeNull();
    await save();
    await savedAndBack();
    expect(me()).toMatchObject({ display_name: 'Anna', birthday: '1992-03-02' });
  });

  it('leaves nothing of a save answered after a log out in the cache', async () => {
    const cleared = jest.spyOn(QueryClient.prototype, 'clear');
    await openForm();
    mock.delayMs = 50;
    await type('Name', 'Ann');
    await save();
    await press('button', 'Back');

    await press('button', 'Log out');
    await act(() => jest.advanceTimersByTimeAsync(200));

    expect(me().display_name).toBe('Ann');
    const client = cleared.mock.contexts[0] as QueryClient;
    expect(client.getQueryCache().findAll({ queryKey: queryKeys.all(PEOPLE.owner.id) })).toEqual(
      [],
    );
  });

  it('is sent once for two presses, and can be left while unanswered', async () => {
    await openForm();
    const update = jest.spyOn(profiles, 'updateProfile').mockReturnValue(new Promise(() => {}));
    await type('Name', 'Ann');
    const button = screen.getByRole('button', { name: 'Save' });

    await act(async () => {
      void fireEvent.press(button);
      void fireEvent.press(button);
    });

    expect(update).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText('Name').props.editable).toBe(false);
    await press('button', 'Back');
    expect(screen).toHavePathname('/me');
    expect(screen.queryByRole('header', { name: 'Discard your changes?' })).toBeNull();
  });

  it('tells of a save that failed after the form was left', async () => {
    await openForm();
    mock.delayMs = 50;
    setMockNetwork('failing');
    await type('Name', 'Ann');

    await save();
    await press('button', 'Back');

    expect(await screen.findByText('Your name and birthday could not be saved.')).toBeOnTheScreen();
  });

  it('says nothing to whoever is in after a log out', async () => {
    await openForm();
    mock.delayMs = 50;
    setMockNetwork('failing');
    await type('Name', 'Ann');
    await save();
    await press('button', 'Back');

    await press('button', 'Log out');
    await act(() => jest.advanceTimersByTimeAsync(100));

    expect(screen).toHavePathname('/sign-in');
    expect(screen.queryByText('Your name and birthday could not be saved.')).toBeNull();
  });

  it('can be left and has a retry when the profile cannot be read', async () => {
    setMockNetwork('offline');
    await openApp('/me');
    await act(async () => router.navigate('/profile'));
    expect(
      await screen.findByText('No network. Check the connection and try again.'),
    ).toBeOnTheScreen();

    setMockNetwork('online');
    await press('button', 'Try again');

    expect(await screen.findByLabelText('Name')).toBeOnTheScreen();
  });
});

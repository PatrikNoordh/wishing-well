import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { Appearance, Text } from 'react-native';

import DeveloperRoute from '@/app/developer';
import { AppProviders } from '@/components/AppProviders';
import { PEOPLE } from '@/lib/api/mock/seed';
import { mock, resetMock } from '@/lib/api/mock/server';
import { i18n } from '@/lib/i18n';

import { openAs } from '../helpers/screenQueries';
import { freshApp } from '../helpers/setupScreens';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({ getPendingResultAsync: jest.fn(async () => null) }));

const { stranger } = PEOPLE;

const routes = {
  index: function Start() {
    return <Text>start</Text>;
  },
  developer: DeveloperRoute,
};

const render = () => renderRouter(routes, { initialUrl: '/developer', wrapper: AppProviders });

function setDevelopmentBuild(value: boolean) {
  Object.assign(globalThis, { __DEV__: value });
}

beforeAll(() => i18n.changeLanguage('en'));

describe('developer screen', () => {
  beforeEach(() => {
    resetMock();
    mock.delayMs = 0;
  });
  afterEach(() => setDevelopmentBuild(true));

  it('cannot be reached outside a development build', async () => {
    setDevelopmentBuild(false);

    await renderRouter(routes, { initialUrl: '/developer' });

    expect(screen).toHavePathname('/');
    expect(screen.queryByText('Developer screen')).toBeNull();
  });

  it('adds 300 wishes to the signed-in person, to try a long list', async () => {
    await render();
    const before = mock.db.wishes.length;

    await fireEvent.press(await screen.findByRole('button', { name: 'Add 300 wishes' }));

    expect(mock.db.wishes).toHaveLength(before + 300);
  });

  it('shows every block in a development build', async () => {
    await render();

    expect(screen).toHavePathname('/developer');
    expect(screen.getByRole('header', { name: 'Developer screen' })).toBeOnTheScreen();
    for (const name of ['Primary', 'Back', 'Favourite', 'Christmas', 'Open sheet', 'Add a wish']) {
      expect(screen.getAllByRole('button', { name }).length).toBeGreaterThan(0);
    }
    expect(screen.getAllByLabelText('Title')).toHaveLength(2);
    for (const name of ['Show offline toast', 'Show error toast', 'A card you can press']) {
      expect(screen.getByRole('button', { name })).toBeOnTheScreen();
    }
    expect(screen.getByRole('button', { name: 'Disabled favourite' })).toBeDisabled();
    expect(screen.getByText('A card')).toBeOnTheScreen();
    expect(screen.getByRole('checkbox', { name: 'Bo' })).toBeOnTheScreen();
    expect(screen.getByText('Your first wish')).toBeOnTheScreen();
    expect(screen.getByText('Could not load the list.')).toBeOnTheScreen();
    // The two Loading blocks, once the mock data has answered.
    await waitFor(() => expect(screen.getByText('Sofa')).toBeOnTheScreen());
    expect(screen.getAllByRole('progressbar', { name: 'Loading' })).toHaveLength(2);
  });

  it('switches between light and dark', async () => {
    const setColorScheme = jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {});
    await render();

    await fireEvent.press(screen.getByRole('button', { name: 'Dark' }));
    expect(setColorScheme).toHaveBeenLastCalledWith('dark');

    await screen.unmount();
    expect(setColorScheme).toHaveBeenLastCalledWith('unspecified');
  });

  it('opens the sheet and closes it with the back button', async () => {
    await render();
    await fireEvent.press(screen.getByRole('button', { name: 'Open sheet' }));
    expect(screen.getByRole('button', { name: 'Close' })).toBeOnTheScreen();

    // What Android's back button calls.
    const [modal] = screen.container.queryAll((node) => node.type === 'Modal');
    await fireEvent(modal, 'requestClose');

    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
  });

  it('shows each person only what is shared with them', async () => {
    await render();
    await waitFor(() => expect(screen.getByText('Sofa')).toBeOnTheScreen());

    await fireEvent.press(screen.getByRole('button', { name: 'Bo' }));
    // The screens are new for Bo, who still looks at his own wishes first.
    await fireEvent.press(screen.getByRole('button', { name: "Anna's wishes" }));
    await waitFor(() => expect(screen.getByText('Cookbook')).toBeOnTheScreen());
    expect(screen.queryByText('Sofa')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Dan' }));
    await fireEvent.press(screen.getByRole('button', { name: "Anna's wishes" }));
    await waitFor(() => expect(screen.getByText('No wishes to show.')).toBeOnTheScreen());
  });

  it('can try the loading and error states', async () => {
    await render();
    await waitFor(() => expect(screen.getByText('Sofa')).toBeOnTheScreen());

    await fireEvent.press(screen.getByRole('button', { name: 'No network' }));
    await waitFor(() =>
      expect(screen.getByText('No network. Check the connection and try again.')).toBeOnTheScreen(),
    );

    await fireEvent.press(screen.getByRole('button', { name: 'Works' }));
    await waitFor(() => expect(screen.getByText('Sofa')).toBeOnTheScreen());
  });
});

describe('the developer screen', () => {
  beforeEach(freshApp);
  afterEach(() => jest.restoreAllMocks());

  it.each([
    ["Open Anna's invite", 'Anna wants to add you as a contact.'],
    ["Open the link to Anna's Birthday", 'Coffee grinder'],
  ])('has "%s", as no real link exists yet', async (name, shown) => {
    await openAs(stranger, '/developer');

    await fireEvent.press(await screen.findByRole('button', { name }));

    expect(await screen.findByText(shown)).toBeOnTheScreen();
  });
});

import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { Appearance, Text } from 'react-native';

import DeveloperRoute from '@/app/developer';
import { i18n } from '@/lib/i18n';

const routes = {
  index: function Start() {
    return <Text>start</Text>;
  },
  developer: DeveloperRoute,
};

function setDevelopmentBuild(value: boolean) {
  Object.assign(globalThis, { __DEV__: value });
}

describe('developer screen', () => {
  beforeAll(() => i18n.changeLanguage('en'));
  afterEach(() => setDevelopmentBuild(true));

  it('cannot be reached outside a development build', async () => {
    setDevelopmentBuild(false);

    await renderRouter(routes, { initialUrl: '/developer' });

    expect(screen).toHavePathname('/');
    expect(screen.queryByText('Developer screen')).toBeNull();
  });

  it('shows every block in a development build', async () => {
    await renderRouter(routes, { initialUrl: '/developer' });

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
    expect(screen.getAllByRole('progressbar', { name: 'Loading' })).toHaveLength(2);
  });

  it('switches between light and dark', async () => {
    const setColorScheme = jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {});
    await renderRouter(routes, { initialUrl: '/developer' });

    await fireEvent.press(screen.getByRole('button', { name: 'Dark' }));
    expect(setColorScheme).toHaveBeenLastCalledWith('dark');

    await screen.unmount();
    expect(setColorScheme).toHaveBeenLastCalledWith('unspecified');
  });

  it('opens the sheet and closes it with the back button', async () => {
    await renderRouter(routes, { initialUrl: '/developer' });
    await fireEvent.press(screen.getByRole('button', { name: 'Open sheet' }));
    expect(screen.getByRole('button', { name: 'Close' })).toBeOnTheScreen();

    // What Android's back button calls.
    const [modal] = screen.container.queryAll((node) => node.type === 'Modal');
    await fireEvent(modal, 'requestClose');

    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
  });
});

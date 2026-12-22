import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { Tabs } from 'expo-router/js-tabs';
import { StyleSheet, Text } from 'react-native';

import { i18n } from '@/lib/i18n';
import { spacing } from '@/theme/spacing';

import { TabBar } from './TabBar';

const onCameraPress = jest.fn();

function Layout() {
  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <TabBar {...props} onCameraPress={onCameraPress} />}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="people" />
      <Tabs.Screen name="reserved" />
      <Tabs.Screen name="me" />
    </Tabs>
  );
}

const page = (name: string) =>
  function Page() {
    return <Text>{`page ${name}`}</Text>;
  };

const routes = {
  _layout: Layout,
  index: page('wishes'),
  people: page('people'),
  reserved: page('reserved'),
  me: page('me'),
};

describe('TabBar', () => {
  beforeAll(() => i18n.changeLanguage('en'));

  it('shows four tabs around the camera button, in order', async () => {
    await renderRouter(routes);

    const names = screen
      .getAllByRole(/^(tab|button)$/)
      .map((element) => element.props.accessibilityLabel);
    expect(names).toEqual(['Wishes', 'People', 'Add a wish', 'Reserved', 'Me']);
    expect(screen.getByRole('tab', { name: 'Wishes', selected: true })).toBeOnTheScreen();
  });

  it('goes to the tab that is pressed', async () => {
    await renderRouter(routes);

    await fireEvent.press(screen.getByRole('tab', { name: 'People' }));

    expect(screen).toHavePathname('/people');
    expect(screen.getByRole('tab', { name: 'People', selected: true })).toBeOnTheScreen();
  });

  it('lets a screen stop the press', async () => {
    const stopped = () => (
      <Tabs tabBar={(props) => <TabBar {...props} onCameraPress={onCameraPress} />}>
        <Tabs.Screen name="index" />
        <Tabs.Screen name="people" listeners={{ tabPress: (event) => event.preventDefault() }} />
      </Tabs>
    );
    await renderRouter({ ...routes, _layout: stopped });

    await fireEvent.press(screen.getByRole('tab', { name: 'People' }));

    expect(screen).toHavePathname('/');
  });

  it('treats the camera as an action, not a tab', async () => {
    await renderRouter(routes);

    await fireEvent.press(screen.getByRole('button', { name: 'Add a wish' }));

    expect(onCameraPress).toHaveBeenCalledTimes(1);
    expect(screen).toHavePathname('/');
  });

  it('has touch targets of 48 dp that can grow', async () => {
    await renderRouter(routes);

    for (const element of screen.getAllByRole(/^(tab|button)$/)) {
      const style = StyleSheet.flatten(element.props.style);
      expect(style.minHeight ?? style.height).toBeGreaterThanOrEqual(spacing.space12);
    }
  });
});

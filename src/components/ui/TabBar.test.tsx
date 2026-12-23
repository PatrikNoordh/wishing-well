import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { Tabs } from 'expo-router/js-tabs';
import { StyleSheet, Text } from 'react-native';

import { TAB_LABEL_MAX_SCALE } from '@/lib/constants';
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

  // Android draws square corners on a background that is added later.
  it('gives every tab a background from the start', async () => {
    await renderRouter(routes);

    const pills = screen.getAllByTestId('tab-pill');
    expect(pills).toHaveLength(4);
    for (const pill of pills) {
      expect(StyleSheet.flatten(pill.props.style).backgroundColor).toBeDefined();
    }
  });

  // A long label takes width from the short one beside it, and the camera stays in the middle.
  it('shares each half of the bar by what its labels need', async () => {
    await renderRouter(routes);

    for (const tab of screen.getAllByRole('tab')) {
      const { flexGrow, flexBasis, minWidth } = StyleSheet.flatten(tab.props.style);
      expect({ flexGrow, flexBasis }).toEqual({ flexGrow: 1, flexBasis: 'auto' });
      expect(minWidth).toBeGreaterThanOrEqual(spacing.space12);
    }
    const halves = screen.getAllByTestId('tab-half');
    expect(halves).toHaveLength(2);
    for (const half of halves) {
      expect(StyleSheet.flatten(half.props.style).flex).toBe(1);
      // Above the bar the screen behind it takes the touches.
      expect(half.props.pointerEvents).toBe('box-none');
    }
  });

  it('stops the labels from growing into each other', async () => {
    await renderRouter(routes);

    for (const name of ['Wishes', 'People', 'Reserved', 'Me']) {
      expect(screen.getByText(name).props.maxFontSizeMultiplier).toBe(TAB_LABEL_MAX_SCALE);
    }
  });
});

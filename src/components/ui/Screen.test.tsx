import { Tabs } from 'expo-router/js-tabs';
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { Text } from 'react-native';

import { i18n } from '@/lib/i18n';

import { Screen } from './Screen';
import { TabBar } from './TabBar';

const onBack = jest.fn();

function Page() {
  return (
    <Screen onBack={onBack}>
      <Text>page</Text>
    </Screen>
  );
}

function TabsLayout() {
  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <TabBar {...props} onCameraPress={jest.fn()} />}
    >
      <Tabs.Screen name="index" />
    </Tabs>
  );
}

// The last one is the Screen's own: the test router may wrap it in one of its own.
const paddedEdges = () => {
  const areas = screen.container.queryAll((node) => node.type === 'RNCSafeAreaView');
  return areas[areas.length - 1].props.edges;
};

describe('Screen', () => {
  beforeAll(() => i18n.changeLanguage('en'));

  it('keeps clear of the bottom of the phone on its own', async () => {
    await renderRouter({ index: Page });

    expect(paddedEdges()).toMatchObject({ top: 'additive', bottom: 'additive' });
  });

  it('leaves the bottom to the tab bar when there is one', async () => {
    await renderRouter({ _layout: TabsLayout, index: Page });

    expect(paddedEdges()).toMatchObject({ top: 'additive', bottom: 'off' });
  });

  it('goes back with its back button', async () => {
    await renderRouter({ index: Page });

    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));

    expect(onBack).toHaveBeenCalledTimes(1);
  });
});

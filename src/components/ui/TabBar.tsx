import type { BottomTabBarProps } from 'expo-router/js-tabs';

import { TabBarView } from './TabBarView';

export type TabBarProps = BottomTabBarProps & { onCameraPress: () => void };

// For the `tabBar` of Expo Router's Tabs. The routes are index, people, reserved and me.
export function TabBar({ state, emitter, navigateToTab, onCameraPress }: TabBarProps) {
  const activeTab = state.routes[state.index].name;

  return (
    <TabBarView
      activeTab={activeTab}
      onCameraPress={onCameraPress}
      onTabPress={(tab) => {
        const route = state.routes.find(({ name }) => name === tab);
        if (!route) return;
        // As Expo Router's own bar does: a screen may act on the press, or stop it.
        const event = emitter.emit({
          type: 'tabPress',
          target: route.key,
          canPreventDefault: true,
        });
        if (tab !== activeTab && !event.defaultPrevented) navigateToTab(route.key);
      }}
    />
  );
}

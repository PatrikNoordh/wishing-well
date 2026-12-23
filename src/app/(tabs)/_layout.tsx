import { useGlobalSearchParams, useRouter } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';

import { TabBar } from '@/components/ui/TabBar';
import { useAfterSignIn } from '@/hooks/useAfterSignIn';
import { useRecoveredPhoto } from '@/hooks/useRecoveredPhoto';
import { categoryParams } from '@/lib/routeParams';

export default function TabsLayout() {
  const router = useRouter();
  // The category chip that is selected, when the Wishes tab is in front.
  const { category } = categoryParams.parse(useGlobalSearchParams());
  useRecoveredPhoto();
  useAfterSignIn();

  // `navigate`, so a double tap opens one Add and one camera.
  const addWish = () =>
    router.navigate({ pathname: '/add', params: category ? { category } : undefined });

  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <TabBar {...props} onCameraPress={addWish} />}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="people" />
      <Tabs.Screen name="reserved" />
      <Tabs.Screen name="me" />
    </Tabs>
  );
}

import { Stack } from 'expo-router';

import { useSession } from '@/contexts/AuthContext';

// Which screens exist depends on who is here. Another address leads to the one that does, so a
// signed-out person reaches no signed-in screen by any route.
export function RootStack() {
  const { session } = useSession();
  const ready = session !== null && !session.needsName;

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={ready}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="welcome" />
        <Stack.Screen name="add" />
        <Stack.Screen name="blocked" />
        <Stack.Screen name="profile" />
        <Stack.Screen name="developer" />
        <Stack.Screen name="wish/[id]" />
        <Stack.Screen name="edit/[id]" />
        <Stack.Screen name="person/[id]" />
        <Stack.Screen name="person-wish/[id]" />
        <Stack.Screen name="invite/[code]" />
        <Stack.Screen name="l/[code]" />
      </Stack.Protected>
      <Stack.Protected guard={session === null}>
        <Stack.Screen name="sign-in" />
      </Stack.Protected>
      <Stack.Protected guard={session !== null && session.needsName}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>
    </Stack>
  );
}

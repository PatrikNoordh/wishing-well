import { useRouter } from 'expo-router';
import { useEffect, useEffectEvent } from 'react';

import { takeAfterSignIn } from '@/lib/afterSignIn';

/** Goes on to where the person was headed before signing in. For the signed-in tabs. */
export function useAfterSignIn() {
  const router = useRouter();
  const open = useEffectEvent(() => {
    const next = takeAfterSignIn();
    if (next) router.navigate(next);
  });
  // After the effect, when the navigator that just appeared can take it.
  useEffect(() => queueMicrotask(() => open()), []);
}

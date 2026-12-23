import { useIsFocused } from 'expo-router';
import { useEffect, useEffectEvent } from 'react';

/**
 * Leaves the screen once its work is done, and only while it is in front: going back under
 * another screen would close that one instead. A covered screen leaves when it is seen again.
 */
export function useLeaveWhen(done: boolean, leave: () => void) {
  const focused = useIsFocused();
  const go = useEffectEvent(leave);
  useEffect(() => {
    if (done && focused) go();
  }, [done, focused]);
}

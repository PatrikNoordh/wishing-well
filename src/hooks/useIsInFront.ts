import { useNavigation } from 'expo-router';
import { useEffect, useRef } from 'react';

/**
 * Whether this screen is what the person sees: still open, and nothing lies on top of it. For
 * what lands after a wait, when they may have gone elsewhere.
 */
export function useIsInFront() {
  const navigation = useNavigation();
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);
  return () => open.current && navigation.isFocused();
}

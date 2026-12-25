import { useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';

import { useReadAll } from './useReadAll';

/**
 * Reads anew when a screen is shown again: tabs stay mounted. The first time it is shown,
 * mounting reads it.
 */
export function useReadOnReturn() {
  const readAll = useReadAll();
  const left = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (left.current) void readAll();
      return () => {
        left.current = true;
      };
    }, [readAll]),
  );
}

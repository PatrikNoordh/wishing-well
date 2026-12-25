import { useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';

import { useReadAll } from './useReadAll';

/** Reads again when a screen that was left is shown again: tabs stay mounted. */
export function useReadOnReturn() {
  const readAll = useReadAll();
  const left = useRef(false);
  useFocusEffect(
    useCallback(() => {
      // Not the first time: mounting has read.
      if (left.current) void readAll({ cancelRefetch: false });
      return () => {
        left.current = true;
      };
    }, [readAll]),
  );
}

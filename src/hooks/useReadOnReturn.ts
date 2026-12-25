import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';

import { useReadAll } from './useReadAll';

/**
 * Reads again when a screen is shown again: tabs stay mounted. The first time it is shown, a
 * read that mounting started is joined, not made twice.
 */
export function useReadOnReturn() {
  const readAll = useReadAll();
  useFocusEffect(useCallback(() => void readAll({ cancelRefetch: false }), [readAll]));
}

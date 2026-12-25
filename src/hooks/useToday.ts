import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { MIDNIGHT_MARGIN_MS } from '@/lib/constants';

/**
 * A moment of today. It changes with the date: at midnight while the screen is open, and when
 * the app or the screen is shown again, as a timer may stand still meanwhile.
 */
export function useToday(): Date {
  const [today, setToday] = useState(() => new Date());
  const look = useCallback(() => {
    const now = new Date();
    setToday((before) => (now.toDateString() === before.toDateString() ? before : now));
  }, []);

  useFocusEffect(look);
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') look();
    });
    return () => listener.remove();
  }, [look]);
  useEffect(() => {
    const midnight = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
    // Just after it, so a timer that is a little early does not find the same day.
    const timer = setTimeout(look, midnight.getTime() - Date.now() + MIDNIGHT_MARGIN_MS);
    return () => clearTimeout(timer);
  }, [today, look]);

  return today;
}

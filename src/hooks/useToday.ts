import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { MIDNIGHT_MARGIN_MS } from '@/lib/constants';

/**
 * A moment of today, taken anew at midnight while the screen is open and each time the app or
 * the screen is shown again. Each of those sets the midnight timer again: it stands still while
 * the phone sleeps, and a changed clock leaves it wrong.
 */
export function useToday(): Date {
  const [today, setToday] = useState(() => new Date());
  const look = useCallback(() => setToday(new Date()), []);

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

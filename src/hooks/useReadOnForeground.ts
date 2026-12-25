import type { QueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { readAnew } from '@/lib/readAnew';

/**
 * Reads anew what is on screen when the app comes to the front. The camera, the share sheet and
 * another app send it to the back. Signed out there is nothing to read.
 *
 * Not through TanStack Query's focusManager: that also holds back a write that waits its turn
 * for as long as the app is at the back.
 */
export function useReadOnForeground(queryClient: QueryClient) {
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      void readAnew(queryClient, { type: 'active' });
    });
    return () => listener.remove();
  }, [queryClient]);
}

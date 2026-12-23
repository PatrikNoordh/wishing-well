import { useIsFocused } from 'expo-router';
import { useEffect, useSyncExternalStore } from 'react';

import { useUploadStore } from '@/contexts/PhotoUploadsContext';

/** The new photo of a wish, if one has been picked since the app started. */
export function useUpload(wishId: string) {
  const store = useUploadStore();
  return useSyncExternalStore(store.subscribe, () => store.get(wishId));
}

/** For the screen that shows a failure in its place, so it is not told in a toast as well. */
export function useWatchUpload(wishId: string) {
  const store = useUploadStore();
  const focused = useIsFocused();
  useEffect(() => (focused ? store.watch(wishId) : undefined), [store, focused, wishId]);
}

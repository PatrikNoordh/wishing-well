import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useEffect, useEffectEvent } from 'react';
import { Platform } from 'react-native';

import { keepRecoveredPhoto } from '@/lib/recoveredPhoto';

/**
 * Android may close the app's screen while the camera is open. The photo then waits here when
 * the app starts again, and goes on to Add.
 */
export function useRecoveredPhoto() {
  const router = useRouter();
  const openAdd = useEffectEvent(() => router.navigate('/add'));

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    ImagePicker.getPendingResultAsync()
      .then((result) => {
        if (!result || !('canceled' in result) || result.canceled) return;
        keepRecoveredPhoto(result.assets[0]);
        openAdd();
      })
      // There is no photo to save, and nothing the person asked for just now.
      .catch(() => {});
  }, []);
}

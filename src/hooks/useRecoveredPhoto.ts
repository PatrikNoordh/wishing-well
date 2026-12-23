import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useEffect, useEffectEvent } from 'react';
import { Platform } from 'react-native';

import { useAuth } from '@/contexts/AuthContext';
import { keepRecoveredPhoto } from '@/lib/recoveredPhoto';

/**
 * Android may close the app's screen while the camera is open. The photo then waits here when
 * the app starts again, and goes on to Add. It is dropped when the app starts signed out, as
 * there is no telling whose it is, and when the session the app started with has ended.
 */
export function useRecoveredPhoto() {
  const router = useRouter();
  const { isStartSession } = useAuth();
  const openAdd = useEffectEvent((photo: ImagePicker.ImagePickerAsset) => {
    if (!isStartSession()) return;
    keepRecoveredPhoto(photo);
    router.navigate('/add');
  });

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    ImagePicker.getPendingResultAsync()
      .then((result) => {
        if (!result || !('canceled' in result) || result.canceled) return;
        openAdd(result.assets[0]);
      })
      // There is no photo to save, and nothing the person asked for just now.
      .catch(() => {});
  }, []);
}

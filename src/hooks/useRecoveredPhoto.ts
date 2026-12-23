import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useEffect, useEffectEvent } from 'react';
import { Platform } from 'react-native';

import { useAuth } from '@/contexts/AuthContext';
import { usePhotoUploads } from '@/hooks/usePhotoUploads';
import { keepCameraTarget, readCameraTarget } from '@/lib/cameraTarget';
import { keepRecoveredPhoto } from '@/lib/recoveredPhoto';

/**
 * Android may close the app's screen while the camera is open. The photo then waits here when
 * the app starts again, and goes on to where it was picked for: a new wish in the category that
 * was selected, or the wish that was getting a new photo. It is dropped when the app starts
 * signed out, as there is no telling whose it is, and when the session the app started with has
 * ended.
 */
export function useRecoveredPhoto() {
  const router = useRouter();
  const { isStartSession, userId } = useAuth();
  const photos = usePhotoUploads();
  const open = useEffectEvent((photo: ImagePicker.ImagePickerAsset) => {
    if (!isStartSession()) return;
    const target = readCameraTarget();
    keepCameraTarget(null);
    if (target && target.userId !== userId) return;
    if (target?.wishId) {
      photos.start(target.wishId, photo);
      router.navigate({ pathname: '/wish/[id]', params: { id: target.wishId } });
      return;
    }
    keepRecoveredPhoto(photo);
    router.navigate({
      pathname: '/add',
      params: target?.categoryId ? { category: target.categoryId } : undefined,
    });
  });

  useEffect(() => {
    // Only Android hands a photo back. Without one, what a picker that never answered was opened
    // for is forgotten.
    if (Platform.OS !== 'android') {
      keepCameraTarget(null);
      return;
    }
    const left = JSON.stringify(readCameraTarget());
    ImagePicker.getPendingResultAsync()
      .then((result) => {
        if (result && 'canceled' in result && !result.canceled) open(result.assets[0]);
        // Unless a picker has been opened for something else meanwhile.
        else if (JSON.stringify(readCameraTarget()) === left) keepCameraTarget(null);
      })
      // There is no photo to save, and nothing the person asked for just now.
      .catch(() => {});
  }, []);
}

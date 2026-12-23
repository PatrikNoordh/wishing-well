import * as ImagePicker from 'expo-image-picker';
import { useRef, useState } from 'react';

import { useAuth } from '@/contexts/AuthContext';
import { keepCameraTarget, type CameraTarget } from '@/lib/cameraTarget';
import type { Photo } from '@/lib/preparePhoto';

// No editing and no filter: a screenshot is as good as a photo, and the system's picker shows
// the latest images first. The location in the file never leaves the phone (preparePhoto).
const PICKER_OPTIONS: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 };

// Why there is no photo yet. Each has a text under `add.`.
export type PickProblem = 'denied' | 'unavailable' | 'pickFailed';

/** The camera and the gallery, one at a time. */
export function usePhotoPicker(
  target: Omit<CameraTarget, 'userId'>,
  onPhoto: (photo: Photo) => void,
) {
  const { userId } = useAuth();
  const [problem, setProblem] = useState<PickProblem | null>(null);
  const picking = useRef(false);

  const pick = async (
    open: () => Promise<ImagePicker.ImagePickerResult | null>,
    failure: PickProblem,
  ) => {
    // A double tap opens one picker.
    if (picking.current) return;
    picking.current = true;
    setProblem(null);
    keepCameraTarget({ userId, ...target });
    try {
      const result = await open();
      if (result && !result.canceled) onPhoto(result.assets[0]);
    } catch {
      setProblem(failure);
    } finally {
      picking.current = false;
      keepCameraTarget(null);
    }
  };

  return {
    problem,
    takePhoto: () =>
      pick(async () => {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          setProblem('denied');
          return null;
        }
        return ImagePicker.launchCameraAsync(PICKER_OPTIONS);
      }, 'unavailable'),
    // The system's picker needs no permission, so none is asked for.
    choosePhoto: () =>
      pick(() => ImagePicker.launchImageLibraryAsync(PICKER_OPTIONS), 'pickFailed'),
  };
}

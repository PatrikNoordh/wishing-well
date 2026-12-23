// What a photo was being picked for. Android may close the app while the camera is open, and
// this is how the photo it held finds its way afterwards. Only ids are kept, with expo-sqlite.
import Storage from 'expo-sqlite/kv-store';
import { z } from 'zod';

const KEY = 'cameraTarget';

const schema = z.object({
  userId: z.string(),
  // The category that was selected, for a new wish.
  categoryId: z.uuid().optional(),
  // The wish that gets a new photo.
  wishId: z.uuid().optional(),
});

export type CameraTarget = z.infer<typeof schema>;

export function keepCameraTarget(target: CameraTarget | null) {
  try {
    Storage.setItemSync(KEY, target ? JSON.stringify(target) : '');
  } catch {
    // Picking goes on. A held photo then becomes a new wish in "All".
  }
}

export function readCameraTarget(): CameraTarget | null {
  try {
    return schema.parse(JSON.parse(Storage.getItemSync(KEY) ?? ''));
  } catch {
    return null;
  }
}

import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { IMAGE_JPEG_QUALITY, IMAGE_MAX_EDGE_PX } from '@/lib/constants';

/** A photo as the camera or the gallery hands it over. */
export type Photo = { uri: string };

/**
 * A smaller copy of the photo, as a new JPEG. Re-encoding leaves EXIF behind, so where and
 * when it was taken never goes further than the phone's own camera file.
 */
export async function preparePhoto({ uri }: Photo): Promise<string> {
  // Bounds both edges and keeps the shape, however the photo is turned.
  const context = ImageManipulator.manipulate(uri, {
    maxWidth: IMAGE_MAX_EDGE_PX,
    maxHeight: IMAGE_MAX_EDGE_PX,
  });
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: IMAGE_JPEG_QUALITY });
  return saved.uri;
}

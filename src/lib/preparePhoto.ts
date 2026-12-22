import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { IMAGE_JPEG_QUALITY, IMAGE_MAX_EDGE_PX } from '@/lib/constants';

export type Photo = { uri: string; width: number; height: number };

/**
 * A smaller copy of the photo, as a new JPEG. Re-encoding leaves EXIF behind, so where and
 * when it was taken never goes further than the phone's own camera file.
 */
export async function preparePhoto({ uri, width, height }: Photo): Promise<string> {
  const context = ImageManipulator.manipulate(uri);
  if (Math.max(width, height) > IMAGE_MAX_EDGE_PX) {
    context.resize(width >= height ? { width: IMAGE_MAX_EDGE_PX } : { height: IMAGE_MAX_EDGE_PX });
  }
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: IMAGE_JPEG_QUALITY });
  return saved.uri;
}

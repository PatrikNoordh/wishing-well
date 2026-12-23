import { usePhotoUrl } from '@/hooks/usePhotos';
import { useUpload } from '@/hooks/useUpload';
import type { Wish } from '@/lib/api/types';

/** What to show as my own wish's photo: the one on its way, or the one saved. */
export function useWishPhoto(wish: Pick<Wish, 'id' | 'image_path'>) {
  const upload = useUpload(wish.id);
  // The file on the phone, so a photo just saved never blinks while it is fetched.
  const local =
    upload && (upload.status !== 'done' || upload.path === wish.image_path) ? upload : undefined;
  const stored = usePhotoUrl(local ? null : wish.image_path);

  if (!local) return { uri: stored.data, status: undefined };
  return { uri: local.photo.uri, status: local.status === 'done' ? undefined : local.status };
}

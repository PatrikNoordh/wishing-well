// The private bucket `wish-images`. Until the backend exists the file stays on the phone and
// only its path is remembered.
import { MOCK_SLOW_UPLOAD_MS } from '@/lib/constants';

import { ApiError } from './errors';
import { canViewImage } from './mock/rules';
import { mock, request } from './mock/server';

/**
 * A name for a new file in `ownerId`'s folder. Chosen before the upload, so that one whose
 * answer was lost can be sent again to the same place, and can be removed.
 */
export const newPhotoPath = (ownerId: string) =>
  `${ownerId}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}.jpg`;

/** Puts a photo at `path`, in the caller's own folder. A file already there is written over. */
export async function uploadPhoto(uri: string, path: string): Promise<void> {
  // As set when the upload starts.
  const { upload } = mock;
  if (upload === 'slow') await new Promise((resolve) => setTimeout(resolve, MOCK_SLOW_UPLOAD_MS));
  return request((db, me) => {
    if (upload === 'failing') throw new ApiError('network');
    if (path.split('/')[0] !== me) throw new ApiError('not_allowed');
    db.photos[path] = uri;
  });
}

/** Removes the file from the caller's own folder. A file that is already gone is no error. */
export function deletePhoto(path: string): Promise<void> {
  return request((db, me) => {
    if (path.split('/')[0] !== me) throw new ApiError('not_allowed');
    delete db.photos[path];
  });
}

/** Where to show the photo from, or null when the caller may not see it. */
export function fetchPhotoUrl(path: string): Promise<string | null> {
  return request((db, me) =>
    path.split('/')[0] === me || canViewImage(db, me, path) ? (db.photos[path] ?? null) : null,
  );
}

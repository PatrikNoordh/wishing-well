// The private bucket `wish-images`. Until the backend exists the file stays on the phone and
// only its path is remembered.
import { ApiError } from './errors';
import { newId } from './mock/db';
import { canViewImage } from './mock/rules';
import { request } from './mock/server';

/** Puts a photo in the caller's own folder. Returns the `image_path` for the wish. */
export function uploadPhoto(uri: string): Promise<string> {
  return request((db, me) => {
    const path = `${me}/${newId()}.jpg`;
    db.photos[path] = uri;
    return path;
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

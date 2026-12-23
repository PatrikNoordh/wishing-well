import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/contexts/AuthContext';
import { useNotice } from '@/contexts/NoticeContext';
import { useUploadStore, type Upload } from '@/contexts/PhotoUploadsContext';
import { useDeletePhoto, useUploadPhoto } from '@/hooks/usePhotos';
import { useUpdateWish } from '@/hooks/useWishes';
import { ApiError } from '@/lib/api/errors';
import { newPhotoPath } from '@/lib/api/photos';
import { watchSession } from '@/lib/api/session';
import type { Wish } from '@/lib/api/types';
import { fetchWish } from '@/lib/api/wishes';
import { preparePhoto, type Photo } from '@/lib/preparePhoto';
import { queryKeys } from '@/lib/queryKeys';
import { readAgain } from '@/lib/readAgain';

/**
 * Gives one of my own wishes its photo, a first or a new one. It goes on when the screen that
 * asked is gone. The new file is sent first, then the row is pointed at it, and only then is
 * the old file removed (docs/data-safety.md § 4).
 */
export function usePhotoUploads() {
  const { t } = useTranslation();
  const { userId } = useAuth();
  const store = useUploadStore();
  const queryClient = useQueryClient();
  const tell = useNotice();
  const { mutateAsync: upload } = useUploadPhoto();
  const { mutateAsync: removeFile } = useDeletePhoto();
  const { mutateAsync: update } = useUpdateWish();
  // The session this screen was opened in, and so whose wish and photo this is.
  const [stillSignedIn] = useState(watchSession);

  // A step is made as whoever is signed in when it starts, so none starts once that session is
  // over: not after a slow camera, and not between two writes.
  const step = <T>(work: () => Promise<T>) => {
    if (!stillSignedIn()) throw new ApiError('not_signed_in');
    return work();
  };

  const titleOf = (wishId: string) =>
    queryClient.getQueryData<Wish | null>(queryKeys.wish(userId, wishId))?.title ??
    queryClient
      .getQueryData<Wish[]>(queryKeys.wishes(userId, userId))
      ?.find((wish) => wish.id === wishId)?.title ??
    t('wish.untitled');

  const readWishAgain = (wishId: string) =>
    readAgain(queryClient, queryKeys.wishes(userId, userId), queryKeys.wish(userId, wishId));

  // A file that cannot be removed now stays listed for the next time. At worst it is left
  // unused in the owner's own folder, which nobody else can read.
  const discard = async (wishId: string, paths: string[]) => {
    for (const path of paths) {
      try {
        await step(() => removeFile(path));
        store.files(wishId).delete(path);
      } catch {}
    }
  };
  const allBut = (wishId: string, kept: string | null | undefined) =>
    [...store.files(wishId)].filter((path) => path !== kept);

  const run = async (wishId: string, job: Upload) => {
    // False once a newer photo has been picked for the wish, or this one has been dropped.
    const isCurrent = () => store.get(wishId)?.path === job.path;
    const read = async () => {
      const wish = await step(() => fetchWish(wishId));
      // Deleted, here or on another phone: nothing will ever point at what was sent.
      if (!wish) throw new ApiError('not_allowed');
      return wish;
    };
    // From then on the row may point at the file, also when the answer is lost.
    let written = false;
    try {
      // An earlier photo of this wish may still be on its way into the row.
      await store.written(wishId);
      if (job.base === undefined) job.base = (await read()).image_path;
      const prepared = (job.prepared ??= await step(() => preparePhoto(job.photo)));
      if (!isCurrent()) return;
      await step(() => upload({ uri: prepared, path: job.path }));
      if (!isCurrent()) return discard(wishId, [job.path]);
      const saved = (await read()).image_path;
      if (!isCurrent()) return discard(wishId, [job.path]);
      // Already there when the answer to the write was lost.
      if (saved !== job.path) {
        if (saved !== job.base) {
          // Changed from another phone since this one set out.
          store.remove(wishId);
          tell(t('photo.newer', { title: titleOf(wishId) }));
          readWishAgain(wishId);
          return discard(wishId, allBut(wishId, saved));
        }
        if (saved) store.files(wishId).add(saved);
        written = true;
        await store.write(
          wishId,
          step(() => update({ wishId, changes: { image_path: job.path } })),
        );
      }
      // The newer photo takes it from here, and removes this one with the rest.
      if (!isCurrent()) return;
      store.set(wishId, { ...job, status: 'done' });
      await discard(wishId, allBut(wishId, job.path));
    } catch (error) {
      if (!stillSignedIn()) return;
      // A newer photo, or giving up, has taken over. Once written, the file is theirs to remove.
      if (!isCurrent()) return written ? undefined : discard(wishId, [job.path]);
      if (error instanceof ApiError && error.code === 'not_allowed') {
        store.remove(wishId);
        readWishAgain(wishId);
        return discard(wishId, [...store.files(wishId)]);
      }
      store.set(wishId, { ...job, status: 'failed', error });
      if (!store.watched(wishId) && !job.inSight?.())
        tell(t('photo.notSavedOf', { title: titleOf(wishId) }));
    }
  };

  const go = (wishId: string, job: Upload) => {
    store.set(wishId, job);
    void run(wishId, job);
  };

  return {
    start: (wishId: string, photo: Photo, inSight?: () => boolean) => {
      const path = newPhotoPath(userId);
      store.files(wishId).add(path);
      go(wishId, { photo, path, inSight, status: 'uploading' });
    },
    retry: (wishId: string) => {
      const job = store.get(wishId);
      // A second press finds it on its way already.
      if (job?.status === 'failed') go(wishId, { ...job, status: 'uploading', error: undefined });
    },
    /** Gives up on the new photo, or clears up after a wish that has been deleted. */
    drop: async (wishId: string) => {
      const sent = [...store.files(wishId)];
      store.remove(wishId);
      // Nothing was ever sent for it.
      if (sent.length === 0) return;
      try {
        await store.written(wishId);
        // Whatever the wish points at stays, also a write whose answer was lost.
        const wish = await step(() => fetchWish(wishId));
        readWishAgain(wishId);
        await discard(
          wishId,
          sent.filter((path) => path !== wish?.image_path),
        );
      } catch {
        // Not known what the wish points at, so nothing is removed.
      }
    },
  };
}

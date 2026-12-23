import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/contexts/AuthContext';
import { useNotice } from '@/contexts/NoticeContext';
import { useUploadStore, type Upload } from '@/contexts/PhotoUploadsContext';
import { useDeletePhoto, useUploadPhoto } from '@/hooks/usePhotos';
import { useUpdateWish } from '@/hooks/useWishes';
import { ApiError, SharingChangedError } from '@/lib/api/errors';
import { newPhotoPath } from '@/lib/api/photos';
import { watchSession } from '@/lib/api/session';
import type { Wish } from '@/lib/api/types';
import { fetchWish, type WishAsRead } from '@/lib/api/wishes';
import { keepWrittenAt, markChosen, writtenAt } from '@/lib/chosenWishes';
import { NEW_WISH_AUDIENCE } from '@/lib/constants';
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
  const { mutateAsync: update } = useUpdateWish({ ofPhoto: true });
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

  /**
   * The one way a sent or replaced file is removed. The row is read first, once nothing is being
   * written to it, and what it points at stays: a write whose answer was lost may have put any
   * of them there. If it cannot be read, all of them stay. A file left over is better than a
   * lost photo, and it stays listed for the next time.
   */
  const discard = async (wishId: string, paths: string[]) => {
    if (paths.length === 0) return;
    // Listed again: giving up may have struck a file off before its upload had landed.
    for (const path of paths) store.files(wishId).add(path);
    try {
      await store.written(wishId);
      const wish = await step(() => fetchWish(wishId));
      for (const path of paths) {
        if (path === wish?.image_path) continue;
        await step(() => removeFile(path));
        store.files(wishId).delete(path);
      }
    } catch {
      // The rest is left, as above.
    }
  };
  const allBut = (wishId: string, kept: string | null | undefined) =>
    [...store.files(wishId)].filter((path) => path !== kept);

  /**
   * Points the row at a sent file. On a new wish that nobody has chosen for yet, the write tells
   * this phone's own from one made elsewhere (lib/chosenWishes): after one of those "Save" leaves
   * who sees the wish alone, and the photo is still written.
   */
  const attach = async (wish: Wish, path: string) => {
    const write = (was?: WishAsRead) =>
      step(() => update({ wishId: wish.id, changes: { image_path: path }, was }));
    const at = writtenAt(wish.id);
    if (!at || wish.audience !== NEW_WISH_AUDIENCE) return write();
    try {
      keepWrittenAt(wish.id, (await write({ updated_at: at })).updated_at);
    } catch (error) {
      if (!(error instanceof SharingChangedError)) throw error;
      markChosen(wish.id);
      await write();
    }
  };

  const run = async (wishId: string, job: Upload) => {
    // False once a newer photo has been picked for the wish, or this one has been dropped.
    const isCurrent = () => store.get(wishId)?.path === job.path;
    const read = async () => {
      const wish = await step(() => fetchWish(wishId));
      // Deleted, here or on another phone: nothing will ever point at what was sent.
      if (!wish) throw new ApiError('not_allowed');
      return wish;
    };
    try {
      // An earlier photo of this wish may still be on its way into the row.
      await store.written(wishId);
      if (job.base === undefined) job.base = (await read()).image_path;
      const prepared = (job.prepared ??= await step(() => preparePhoto(job.photo)));
      if (!isCurrent()) return;
      await step(() => upload({ uri: prepared, path: job.path }));
      const wish = await read();
      const saved = wish.image_path;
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
        await store.write(wishId, attach(wish, job.path));
      }
      // The newer photo takes it from here, and removes this one with the rest.
      if (!isCurrent()) return;
      store.set(wishId, { ...job, status: 'done' });
      await discard(wishId, allBut(wishId, job.path));
    } catch (error) {
      // A newer photo, or giving up, has taken over.
      if (!isCurrent()) return discard(wishId, [job.path]);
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

  const drop = async (wishId: string) => {
    const sent = [...store.files(wishId)];
    store.remove(wishId);
    // Nothing was ever sent for it.
    if (sent.length === 0) return;
    // A write whose answer was lost shows now.
    readWishAgain(wishId);
    await discard(wishId, sent);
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
    drop,
    /** For a delete that was not answered: clears up if the wish turns out to be gone. */
    dropIfGone: async (wishId: string) => {
      if (store.files(wishId).size === 0) return;
      try {
        if (await step(() => fetchWish(wishId))) return;
      } catch {
        // It cannot be told, so the files stay.
        return;
      }
      await drop(wishId);
    },
  };
}

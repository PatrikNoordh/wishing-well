import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useAddListItem } from '@/hooks/useListItems';
import { useDeletePhoto, useUploadPhoto } from '@/hooks/usePhotos';
import { useCreateWish, useUpdateWish } from '@/hooks/useWishes';
import { ApiError, type ErrorCode } from '@/lib/api/errors';
import { watchSession } from '@/lib/api/session';
import { NEW_WISH_AUDIENCE } from '@/lib/constants';
import { preparePhoto, type Photo } from '@/lib/preparePhoto';

// What a category that was removed meanwhile answers. The wish is in "All" either way.
const CATEGORY_GONE: readonly ErrorCode[] = ['owner_mismatch', 'not_allowed'];

export type SaveState =
  | { status: 'idle' }
  | { status: 'saving'; uri: string }
  | { status: 'failed'; uri: string; error: unknown }
  | { status: 'saved'; uri: string; wishId: string };

// What has been done so far, so a retry goes on from there and never makes a second wish.
type Job = { photo: Photo; wishId?: string; filed?: boolean; prepared?: string; path?: string };

/**
 * Saves a photo as a new wish at once, before it has a real name. The wish comes first and the
 * photo after it (docs/data-safety.md § 4).
 */
export function useSaveNewWish(categoryId?: string) {
  const { t } = useTranslation();
  // The session Add was opened in, and so whose wish and photo this is.
  const [stillSignedIn] = useState(watchSession);
  const { mutateAsync: upload } = useUploadPhoto();
  const { mutateAsync: removeFile } = useDeletePhoto();
  const { mutateAsync: create } = useCreateWish();
  const { mutateAsync: update } = useUpdateWish();
  const { mutateAsync: addToCategory } = useAddListItem();
  const [state, setState] = useState<SaveState>({ status: 'idle' });
  const job = useRef<Job>(null);
  const running = useRef(false);

  // A step is made as whoever is signed in when it starts, so none starts once that session is
  // over: not after a slow camera, and not between two writes.
  const step = <T>(work: () => Promise<T>) => {
    if (!stillSignedIn()) throw new ApiError('not_signed_in');
    return work();
  };

  const run = async (current: Job) => {
    if (running.current) return;
    running.current = true;
    setState({ status: 'saving', uri: current.photo.uri });
    try {
      current.wishId ??= (
        await step(() => create({ title: t('wish.untitled'), audience: NEW_WISH_AUDIENCE }))
      ).id;
      const wishId = current.wishId;
      if (categoryId && !current.filed) {
        await step(() => addToCategory({ list_id: categoryId, wish_id: wishId })).catch((error) => {
          if (!(error instanceof ApiError && CATEGORY_GONE.includes(error.code))) throw error;
        });
        current.filed = true;
      }
      current.prepared ??= await step(() => preparePhoto(current.photo));
      const prepared = current.prepared;
      current.path ??= await step(() => upload(prepared));
      const path = current.path;
      await step(() => update({ wishId, changes: { image_path: path } })).catch(async (error) => {
        // Refused: the wish was deleted while its photo was on the way, so nothing would ever
        // point at the file. Any other failure keeps it for the retry.
        if (error instanceof ApiError && error.code === 'not_allowed') {
          await step(() => removeFile(path)).catch(() => {});
        }
        throw error;
      });
      setState({ status: 'saved', uri: current.photo.uri, wishId });
    } catch (error) {
      setState({ status: 'failed', uri: current.photo.uri, error });
    } finally {
      running.current = false;
    }
  };

  return {
    state,
    save: (photo: Photo) => {
      job.current = { photo };
      return run(job.current);
    },
    retry: () => job.current && run(job.current),
  };
}

import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useAddListItem } from '@/hooks/useListItems';
import { useUploadPhoto } from '@/hooks/usePhotos';
import { useCreateWish } from '@/hooks/useWishes';
import { ApiError, type ErrorCode } from '@/lib/api/errors';
import { preparePhoto, type Photo } from '@/lib/preparePhoto';

// What a category that was removed meanwhile answers. The wish is in "All" either way.
const CATEGORY_GONE: readonly ErrorCode[] = ['owner_mismatch', 'not_allowed'];

export type SaveState =
  | { status: 'idle' }
  | { status: 'saving'; uri: string }
  | { status: 'failed'; uri: string; error: unknown }
  | { status: 'saved'; wishId: string };

// What has been done so far, so a retry goes on from there and never makes a second wish.
type Job = { photo: Photo; prepared?: string; path?: string; wishId?: string };

/** Saves a photo as a new wish at once, before it has a real name. */
export function useSaveNewWish(categoryId?: string) {
  const { t } = useTranslation();
  const { mutateAsync: upload } = useUploadPhoto();
  const { mutateAsync: create } = useCreateWish();
  const { mutateAsync: addToCategory } = useAddListItem();
  const [state, setState] = useState<SaveState>({ status: 'idle' });
  const job = useRef<Job>(null);
  const running = useRef(false);

  const run = async (current: Job) => {
    if (running.current) return;
    running.current = true;
    setState({ status: 'saving', uri: current.photo.uri });
    try {
      current.prepared ??= await preparePhoto(current.photo);
      current.path ??= await upload(current.prepared);
      current.wishId ??= (await create({ title: t('wish.untitled'), image_path: current.path })).id;
      if (categoryId) {
        await addToCategory({ list_id: categoryId, wish_id: current.wishId }).catch((error) => {
          if (!(error instanceof ApiError && CATEGORY_GONE.includes(error.code))) throw error;
        });
      }
      setState({ status: 'saved', wishId: current.wishId });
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

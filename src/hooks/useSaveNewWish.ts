import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useNotice } from '@/contexts/NoticeContext';
import { useIsInFront } from '@/hooks/useIsInFront';
import { useAddListItem } from '@/hooks/useListItems';
import { usePhotoUploads } from '@/hooks/usePhotoUploads';
import { useCreateWish } from '@/hooks/useWishes';
import { ApiError, type ErrorCode } from '@/lib/api/errors';
import { watchSession } from '@/lib/api/session';
import { keepWrittenAt } from '@/lib/chosenWishes';
import { NEW_WISH_AUDIENCE } from '@/lib/constants';
import type { Photo } from '@/lib/preparePhoto';

// What filing a wish answers when there is nothing to do: the category was removed meanwhile, or
// it is "All", as after my own link to it. The wish is in "All" either way.
const NOTHING_TO_FILE: readonly ErrorCode[] = [
  'owner_mismatch',
  'not_allowed',
  'main_list_has_no_items',
];

export type SaveState =
  | { status: 'idle' }
  | { status: 'saving'; uri: string }
  | { status: 'failed'; uri: string; error: unknown }
  | { status: 'saved'; uri: string; wishId: string };

// What has been done so far, so a retry goes on from there and never makes a second wish.
type Job = { photo: Photo; wishId?: string };

/**
 * Saves a photo as a new wish at once, before it has a real name. The wish comes first and the
 * photo after it (docs/data-safety.md § 4). Nothing waits for the upload.
 */
export function useSaveNewWish(categoryId?: string) {
  const { t } = useTranslation();
  // The session Add was opened in, and so whose wish and photo this is.
  const [stillSignedIn] = useState(watchSession);
  const { mutateAsync: create } = useCreateWish();
  const { mutateAsync: addToCategory } = useAddListItem();
  const photos = usePhotoUploads();
  const tell = useNotice();
  const isInFront = useIsInFront();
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
      if (!current.wishId) {
        const wish = await step(() =>
          create({ title: t('wish.untitled'), audience: NEW_WISH_AUDIENCE }),
        );
        current.wishId = wish.id;
        keepWrittenAt(wish.id, wish.updated_at);
        photos.start(wish.id, current.photo, isInFront);
      }
      const wishId = current.wishId;
      if (categoryId) {
        await step(() => addToCategory({ list_id: categoryId, wish_id: wishId })).catch((error) => {
          if (!(error instanceof ApiError && NOTHING_TO_FILE.includes(error.code))) throw error;
        });
      }
      setState({ status: 'saved', uri: current.photo.uri, wishId });
    } catch (error) {
      setState({ status: 'failed', uri: current.photo.uri, error });
      // Left before the answer: the screen that would say it is gone.
      if (!isInFront()) {
        tell(
          current.wishId
            ? t('category.notFiled', { title: t('wish.untitled') })
            : t('photo.wishNotSaved'),
        );
      }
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

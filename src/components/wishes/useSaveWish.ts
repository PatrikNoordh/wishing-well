import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useNotice } from '@/contexts/NoticeContext';
import { useIsInFront } from '@/hooks/useIsInFront';
import { useLeaveWhen } from '@/hooks/useLeaveWhen';
import { useUpdateWish } from '@/hooks/useWishes';
import type { Wish } from '@/lib/api/types';
import { SharingChangedError } from '@/lib/api/errors';
import type { WishAsRead, WishChanges } from '@/lib/api/wishes';
import { markChosen } from '@/lib/chosenWishes';

/**
 * The write behind a wish's form, one at a time. `onSaved` runs after the screen has drawn the
 * wish as saved, so that DiscardGuard has let go of it first, and only while the form is in
 * front. A failure is shown by the form, and told in a toast when the form is not in front.
 */
export function useSaveWish(wish: Wish, onSaved: () => void) {
  const { t } = useTranslation();
  const tell = useNotice();
  const isInFront = useIsInFront();
  const update = useUpdateWish();
  // Set in the press itself: the mutation's own state comes a moment later, and "Back" in that
  // moment would ask about changes that are on their way.
  const [sent, setSent] = useState(false);
  const [saved, setSaved] = useState(false);
  // A second press can land before the first is drawn, so the state cannot say it.
  const sending = useRef(false);
  useLeaveWhen(saved, onSaved);
  return {
    error: update.error,
    saving: update.isPending,
    /**
     * The form is on its way or saved: nothing typed would be lost by leaving, and nothing more
     * can be typed. After a failure it can again.
     */
    settled: saved || (sent && !update.isError),
    save: (changes: WishChanges, was?: WishAsRead) => {
      if (sending.current) return;
      sending.current = true;
      // Nothing to write is as good as written.
      if (Object.keys(changes).length === 0) {
        setSaved(true);
        return;
      }
      setSent(true);
      // Not mutate(): its callbacks are dropped with the screen.
      update.mutateAsync({ wishId: wish.id, changes, was }).then(
        () => setSaved(true),
        (error) => {
          sending.current = false;
          // Written to since it was read, maybe by "Only me" on another phone: from here on
          // saving leaves who sees it alone.
          if (error instanceof SharingChangedError) markChosen(wish.id);
          if (!isInFront()) tell(t('wish.notSaved', { title: wish.title }));
        },
      );
    },
  };
}

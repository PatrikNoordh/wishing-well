import { useEffect, useEffectEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useNotice } from '@/contexts/NoticeContext';
import { useIsHere } from '@/hooks/useIsHere';
import { useUpdateWish } from '@/hooks/useWishes';
import type { Wish } from '@/lib/api/types';
import type { WishChanges } from '@/lib/api/wishes';

/**
 * The write behind a wish's form. `onSaved` runs after the screen has drawn the wish as saved,
 * so that DiscardGuard has let go of it first. A failure is shown by the form, or told in a
 * toast when the form is gone.
 */
export function useSaveWish(wish: Wish, onSaved: () => void) {
  const { t } = useTranslation();
  const tell = useNotice();
  const isHere = useIsHere();
  const update = useUpdateWish();
  // Set in the press itself: the mutation's own state comes a moment later, and "Back" in that
  // moment would ask about changes that are on their way.
  const [sent, setSent] = useState(false);
  const [saved, setSaved] = useState(false);
  const leave = useEffectEvent(onSaved);
  useEffect(() => {
    if (saved) leave();
  }, [saved]);

  return {
    error: update.error,
    saving: update.isPending,
    /** Nothing typed would be lost by leaving now. After a failure it would again. */
    settled: saved || (sent && !update.isError),
    save: (changes: WishChanges) => {
      // Nothing to write is as good as written.
      if (Object.keys(changes).length === 0) {
        setSaved(true);
        return;
      }
      setSent(true);
      // Not mutate(): its callbacks are dropped with the screen.
      update.mutateAsync({ wishId: wish.id, changes }).then(
        () => setSaved(true),
        () => {
          if (!isHere()) tell(t('wish.notSaved', { title: wish.title }));
        },
      );
    },
  };
}

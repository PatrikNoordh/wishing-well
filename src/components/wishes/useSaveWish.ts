import { useEffect, useEffectEvent, useState } from 'react';

import { useUpdateWish } from '@/hooks/useWishes';

/**
 * The write behind a wish's form. `onSaved` runs after the screen has drawn the wish as saved,
 * so that DiscardGuard has let go of it first.
 */
export function useSaveWish(onSaved: () => void) {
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
    save: (wish: Parameters<typeof update.mutate>[0]) => {
      setSent(true);
      update.mutate(wish, { onSuccess: () => setSaved(true) });
    },
  };
}

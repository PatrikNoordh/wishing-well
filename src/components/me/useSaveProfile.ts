import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useNotice } from '@/contexts/NoticeContext';
import { useIsInFront } from '@/hooks/useIsInFront';
import { useLeaveWhen } from '@/hooks/useLeaveWhen';
import { useUpdateProfile } from '@/hooks/useProfile';
import type { ProfileChanges } from '@/lib/api/profiles';
import type { Profile } from '@/lib/api/types';
import { putBack } from '@/lib/profileForm';

/**
 * The write behind "Edit profile", one at a time, as useSaveWish does it for a wish: `onSaved`
 * runs once DiscardGuard has let go, and a failure is told in a toast when the form is gone.
 */
export function useSaveProfile(onSaved: () => void) {
  const { t } = useTranslation();
  const tell = useNotice();
  const isInFront = useIsInFront();
  const update = useUpdateProfile();
  // Set in the press itself: the mutation's own state comes a moment later.
  const [sent, setSent] = useState(false);
  const [saved, setSaved] = useState(false);
  // A second press can land before the first is drawn, so the state cannot say it.
  const sending = useRef(false);
  // What the failed saves sent. Any of it may have gone through though the answer was lost.
  const unconfirmed = useRef<ProfileChanges[]>([]);
  useLeaveWhen(saved, onSaved);

  return {
    error: update.error,
    saving: update.isPending,
    /** On its way or saved: nothing typed would be lost by leaving. After a failure, not. */
    settled: saved || (sent && !update.isError),
    /** Writes `changes`, and takes back what an earlier try may have written, as `fields` says. */
    save: (fields: Required<ProfileChanges>, changes: ProfileChanges) => {
      if (sending.current) return;
      sending.current = true;
      const earlier = unconfirmed.current;
      // Put back since a try that failed: what the profile holds now tells what to write.
      const tookBack = earlier.some((tried) => Object.keys(tried).some((key) => !(key in changes)));
      // Nothing to write is as good as written.
      if (!tookBack && Object.keys(changes).length === 0) {
        setSaved(true);
        return;
      }
      setSent(true);
      const write = tookBack
        ? (current: Profile) => ({ ...putBack(earlier, fields, current), ...changes })
        : changes;
      // Not mutate(): its callbacks are dropped with the screen.
      update.mutateAsync(write).then(
        () => setSaved(true),
        () => {
          sending.current = false;
          unconfirmed.current = [...earlier, changes];
          if (!isInFront()) tell(t('me.notSaved'));
        },
      );
    },
  };
}

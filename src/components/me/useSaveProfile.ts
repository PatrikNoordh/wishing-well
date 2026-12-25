import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useNotice } from '@/contexts/NoticeContext';
import { useIsInFront } from '@/hooks/useIsInFront';
import { useLeaveWhen } from '@/hooks/useLeaveWhen';
import { useUpdateProfile } from '@/hooks/useProfile';
import type { ProfileChanges } from '@/lib/api/profiles';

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
  // What a failed save sent. It may have gone through though its answer was lost.
  const unconfirmed = useRef<ProfileChanges>({});
  useLeaveWhen(saved, onSaved);

  return {
    error: update.error,
    saving: update.isPending,
    /** On its way or saved: nothing typed would be lost by leaving. After a failure, not. */
    settled: saved || (sent && !update.isError),
    /** Writes `changes`, and again what an earlier try sent, as `fields` now has it. */
    save: (fields: Required<ProfileChanges>, changes: ProfileChanges) => {
      if (sending.current) return;
      sending.current = true;
      const write: ProfileChanges = { ...changes };
      if ('display_name' in unconfirmed.current) write.display_name = fields.display_name;
      if ('birthday' in unconfirmed.current) write.birthday = fields.birthday;
      // Nothing to write is as good as written.
      if (Object.keys(write).length === 0) {
        setSaved(true);
        return;
      }
      setSent(true);
      // Not mutate(): its callbacks are dropped with the screen.
      update.mutateAsync(write).then(
        () => setSaved(true),
        () => {
          sending.current = false;
          unconfirmed.current = write;
          if (!isInFront()) tell(t('me.notSaved'));
        },
      );
    },
  };
}

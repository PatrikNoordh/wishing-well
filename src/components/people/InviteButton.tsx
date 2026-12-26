import UserPlus from 'lucide-react-native/icons/user-plus';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Share } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { useNotice } from '@/contexts/NoticeContext';
import { useCreateInvite } from '@/hooks/useInvites';
import { useIsInFront } from '@/hooks/useIsInFront';
import { errorKey } from '@/lib/api/errors';
import { watchSession } from '@/lib/api/session';
import { inviteLinkUrl } from '@/lib/inviteLink';

// Makes an invite and hands its link to the phone's share sheet.
export function InviteButton() {
  const { t } = useTranslation();
  const tell = useNotice();
  const isInFront = useIsInFront();
  const create = useCreateInvite();
  const [problem, setProblem] = useState<string>();
  // A second press can land before the first is drawn.
  const sending = useRef(false);

  const invite = async () => {
    if (sending.current) return;
    sending.current = true;
    setProblem(undefined);
    const stillSignedIn = watchSession();
    try {
      const { code } = await create.mutateAsync();
      if (!stillSignedIn()) return;
      // Left meanwhile: a share sheet must not come up over something else.
      if (!isInFront()) return tell(t('people.inviteNotShared'));
      await Share.share({
        message: t('people.inviteMessage', { link: inviteLinkUrl(code) }),
      });
    } catch (error) {
      const text = `${t('people.inviteFailed')} ${t(errorKey(error))}`;
      if (isInFront()) setProblem(text);
      else tell(text);
    } finally {
      sending.current = false;
    }
  };

  return (
    <>
      <Button
        label={t('people.invite')}
        icon={UserPlus}
        loading={create.isPending}
        onPress={() => void invite()}
      />
      {problem && <Notice kind="error" text={problem} />}
    </>
  );
}

import LinkIcon from 'lucide-react-native/icons/link';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { ListRow } from '@/components/ui/ListRow';
import { Notice } from '@/components/ui/Notice';
import { useNotice } from '@/contexts/NoticeContext';
import { useRevokeInvite } from '@/hooks/useInvites';
import { useIsInFront } from '@/hooks/useIsInFront';
import { errorKey } from '@/lib/api/errors';
import type { Invite } from '@/lib/api/types';
import { formatDate } from '@/lib/format';
import { resolveLocale } from '@/lib/i18n/locale';

// An invite of mine that nobody has accepted, with "Revoke".
export function OpenInviteRow({ invite }: { invite: Invite }) {
  const { t, i18n } = useTranslation();
  const tell = useNotice();
  const isInFront = useIsInFront();
  const revoke = useRevokeInvite();
  const [problem, setProblem] = useState<string>();
  const date = formatDate(invite.expires_at, resolveLocale([i18n.language]));

  const onRevoke = () => {
    setProblem(undefined);
    // Not mutate(): its callbacks are dropped with the row.
    revoke.mutateAsync(invite.id).catch((error) => {
      const text = `${t('people.notRevoked')} ${t(errorKey(error))}`;
      if (isInFront()) setProblem(text);
      else tell(text);
    });
  };

  // "Revoke" is under the row: beside it, large text breaks the words.
  return (
    <>
      <ListRow
        title={t('people.inviteLink')}
        subtitle={t('people.validUntil', { date })}
        leading={<Icon icon={LinkIcon} />}
      />
      <View style={styles.action}>
        <Button
          label={t('people.revoke')}
          accessibilityLabel={t('people.revokeNamed', { date })}
          variant="ghost"
          size="small"
          loading={revoke.isPending}
          onPress={onRevoke}
        />
      </View>
      {problem && <Notice kind="error" text={problem} />}
    </>
  );
}

const styles = StyleSheet.create({
  action: { alignSelf: 'flex-end' },
});

import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text } from 'react-native';

import { Empty, ErrorState, Loading } from '@/components/States';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { useGoBack } from '@/hooks/useGoBack';
import { useAcceptInvite, useInvitePreview } from '@/hooks/useInvites';
import { ApiError, errorKey } from '@/lib/api/errors';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

// What may work on a second try. Any other refusal of an invite is final.
const PASSING: readonly string[] = ['network', 'unknown'];

// An invite opened from a link. Nothing happens before "Accept".
export function InviteScreen({ code }: { code: string }) {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const router = useRouter();
  const goBack = useGoBack();
  const preview = useInvitePreview(code);
  const accept = useAcceptInvite();
  // The preview is gone once the invite is used, so the name is kept from before.
  const [inviter, setInviter] = useState('');

  const done = { label: t('actions.done'), onPress: () => router.dismissTo('/people') };
  const refused =
    accept.error && !(accept.error instanceof ApiError && PASSING.includes(accept.error.code));

  const body = () => {
    if (accept.isSuccess) {
      return (
        <Empty
          title={t('invite.accepted')}
          text={t('invite.acceptedText', { name: inviter })}
          action={done}
        />
      );
    }
    if (refused) return <Empty text={t(errorKey(accept.error))} action={done} />;
    if (preview.data) {
      const { inviter_name: name } = preview.data;
      return (
        <Card padded>
          <Text style={[styles.question, { color: colors.ink }]}>
            {t('invite.question', { name })}
          </Text>
          {accept.error && <Notice kind="error" text={t(errorKey(accept.error))} />}
          <Button
            label={t('invite.accept')}
            loading={accept.isPending}
            onPress={() => {
              setInviter(name);
              accept.mutate(code);
            }}
          />
          <Button label={t('invite.notNow')} variant="ghost" onPress={goBack} />
        </Card>
      );
    }
    if (preview.isFetching) return <Loading shape="rows" />;
    if (preview.error) {
      return (
        <ErrorState text={t(errorKey(preview.error))} onRetry={() => void preview.refetch()} />
      );
    }
    // Unknown, used and expired answer the same before "Accept".
    return preview.data === null ? (
      <Empty text={t('invite.dead')} action={done} />
    ) : (
      <Loading shape="rows" />
    );
  };

  return (
    <Screen title={t('invite.title')} onBack={goBack}>
      {body()}
    </Screen>
  );
}

const styles = StyleSheet.create({
  question: typography.heading,
});

import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text } from 'react-native';

import { Empty, ErrorState, Loading } from '@/components/States';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { useNotice } from '@/contexts/NoticeContext';
import { useGoBack } from '@/hooks/useGoBack';
import { useAcceptInvite, useInvitePreview, useInvites } from '@/hooks/useInvites';
import { useIsInFront } from '@/hooks/useIsInFront';
import { ApiError, errorKey } from '@/lib/api/errors';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

import { AfterAccept } from './AfterAccept';

// What may work on a second try. Any other refusal of an invite is final.
const PASSING: readonly string[] = ['network', 'unknown'];

// Whether the server said no. Otherwise "Accept" may have gone through, its answer lost.
const isRefusal = (error: unknown) => error instanceof ApiError && !PASSING.includes(error.code);

// An invite opened from a link. Nothing happens before "Accept".
export function InviteScreen({ code }: { code: string }) {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const router = useRouter();
  const goBack = useGoBack();
  const tell = useNotice();
  const isInFront = useIsInFront();
  // My own open invites: the preview does not say whose an invite is.
  const invites = useInvites();
  const preview = useInvitePreview(code);
  const accept = useAcceptInvite();
  // The preview is gone once the invite is used, so the name is kept from before.
  const [inviter, setInviter] = useState('');
  // An "Accept" that got no answer: it may have made the two contacts.
  const [unanswered, setUnanswered] = useState(false);
  // A second press can land before the first is drawn.
  const sending = useRef(false);

  const leave = () => router.dismissTo('/people');
  const done = { label: t('actions.done'), onPress: leave };
  const refused = isRefusal(accept.error);
  // Not "used" or "dead" when it was this person who may have used it.
  const unsure =
    (unanswered && accept.error instanceof ApiError && accept.error.code === 'invite_used') ||
    (!!accept.error && !refused && preview.data === null);

  const onAccept = async (name: string) => {
    if (sending.current) return;
    sending.current = true;
    setInviter(name);
    try {
      // Not mutate(): its callbacks are dropped with the screen.
      await accept.mutateAsync(code);
    } catch (error) {
      if (!isRefusal(error)) setUnanswered(true);
      if (!isInFront()) {
        const failed = isRefusal(error) ? 'invite.notAccepted' : 'invite.notConfirmed';
        tell(`${t(failed, { name })} ${t(errorKey(error))}`);
      }
    } finally {
      sending.current = false;
    }
  };

  const body = () => {
    if (accept.isSuccess) {
      return <AfterAccept name={inviter} connectionId={accept.data} onDone={leave} />;
    }
    if (unsure) return <Empty text={t('invite.unsure', { name: inviter })} action={done} />;
    if (refused) return <Empty text={t(errorKey(accept.error))} action={done} />;
    if (invites.data?.some((invite) => invite.code === code)) {
      return <Empty text={t('errors.invite_own')} action={done} />;
    }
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
            onPress={() => void onAccept(name)}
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

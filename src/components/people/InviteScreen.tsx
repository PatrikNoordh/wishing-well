import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text } from 'react-native';

import { Empty, ErrorState, Loading } from '@/components/States';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { ReadNotice } from '@/components/ui/ReadNotice';
import { Screen } from '@/components/ui/Screen';
import { useNotice } from '@/contexts/NoticeContext';
import { useGoBack } from '@/hooks/useGoBack';
import { useAcceptInvite, useInvitePreview, useInvitesReadFromNow } from '@/hooks/useInvites';
import { useIsInFront } from '@/hooks/useIsInFront';
import { ApiError, errorKey } from '@/lib/api/errors';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

import { AfterAccept } from './AfterAccept';

// What may work on a second try. Any other refusal of an invite is final.
const PASSING: readonly string[] = ['network', 'unknown'];

// Whether the server said no. Otherwise "Accept" may have gone through, its answer lost.
const isRefusal = (error: unknown) => error instanceof ApiError && !PASSING.includes(error.code);

// What an invite answers when it may have been this person's "Accept" that used it up, or when
// its row is gone, which tells nothing about that.
const MAY_HAVE_WORKED: readonly string[] = ['invite_used', 'invite_not_found'];

// An invite opened from a link. Nothing happens before "Accept".
export function InviteScreen({ code }: { code: string }) {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const router = useRouter();
  const goBack = useGoBack();
  const tell = useNotice();
  const isInFront = useIsInFront();
  // My own open invites: the preview does not say whose an invite is.
  const invites = useInvitesReadFromNow();
  const preview = useInvitePreview(code);
  const accept = useAcceptInvite();
  // Whether the question has been up, which it only is once the invite is known not to be my
  // own. A read that fails later takes nothing away.
  const [offered, setOffered] = useState(false);
  // The preview is gone once the invite is used, so the name is kept from before.
  const [inviter, setInviter] = useState('');
  // An "Accept" that got no answer: it may have made the two contacts.
  const [unanswered, setUnanswered] = useState(false);
  // The same for what lands later: a press can come before the state is drawn.
  const lostAnAnswer = useRef(false);
  // A second press can land before the first is drawn.
  const sending = useRef(false);

  const leave = () => router.dismissTo('/people');
  const done = { label: t('actions.done'), onPress: leave };
  const refused = isRefusal(accept.error);
  // Not "used" or "dead" when it was this person who may have used it.
  const unsure =
    (unanswered &&
      accept.error instanceof ApiError &&
      MAY_HAVE_WORKED.includes(accept.error.code)) ||
    (!!accept.error && !refused && preview.data === null);

  const onAccept = async (name: string) => {
    if (sending.current) return;
    sending.current = true;
    setInviter(name);
    try {
      // Not mutate(): its callbacks are dropped with the screen.
      await accept.mutateAsync(code);
      // Left meanwhile: the contact is made all the same, so it is not left unsaid.
      if (!isInFront()) tell(t('invite.acceptedElsewhere', { name }), 'default');
    } catch (error) {
      const earlierUnanswered = lostAnAnswer.current;
      if (!isRefusal(error)) {
        lostAnAnswer.current = true;
        setUnanswered(true);
      }
      if (isInFront()) return;
      // After a lost answer a refusal says nothing about whether the two became contacts.
      if (earlierUnanswered && isRefusal(error)) return tell(t('invite.notConfirmed', { name }));
      const failed = isRefusal(error) ? 'invite.notAccepted' : 'invite.notConfirmed';
      tell(`${t(failed, { name })} ${t(errorKey(error))}`);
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
      // Nothing is offered before it is known not to be my own invite: only a read of my invites
      // that answered while this screen was up says so. An older one may be of my invites before
      // this one, and a failed one says nothing, also while the next is on its way.
      if (!offered) {
        if (!invites.isSuccess || !invites.isFetchedAfterMount) {
          return invites.error && invites.isFetchedAfterMount ? (
            <ErrorState text={t(errorKey(invites.error))} onRetry={() => void invites.refetch()} />
          ) : (
            <Loading shape="rows" />
          );
        }
        setOffered(true);
      }
      const { inviter_name: name } = preview.data;
      const readError = invites.error ?? preview.error;
      const retry = () => void Promise.all([invites.refetch(), preview.refetch()]);
      return (
        <Card padded>
          {readError && <ReadNotice error={readError} onRetry={retry} />}
          <Text style={[styles.question, { color: colors.ink }]}>
            {t('invite.question', { name })}
          </Text>
          {accept.error && <Notice kind="error" text={t(errorKey(accept.error))} />}
          <Button
            label={t('invite.accept')}
            loading={accept.isPending}
            onPress={() => void onAccept(name)}
          />
          {/* Off while "Accept" is on its way: it could no longer be declined. */}
          <Button
            label={t('invite.notNow')}
            variant="ghost"
            disabled={accept.isPending}
            onPress={goBack}
          />
        </Card>
      );
    }
    if (preview.isFetching) return <Loading shape="rows" />;
    if (preview.error) {
      return (
        <ErrorState text={t(errorKey(preview.error))} onRetry={() => void preview.refetch()} />
      );
    }
    // Not "dead" while "Accept" is on its way: an earlier one may have used the invite.
    if (accept.isPending) return <Loading shape="rows" />;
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

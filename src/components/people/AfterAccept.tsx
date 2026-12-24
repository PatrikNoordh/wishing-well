import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text } from 'react-native';

import { ShareSheet } from '@/components/sharing/ShareSheet';
import { Empty } from '@/components/States';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { useAuth } from '@/contexts/AuthContext';
import { useContacts } from '@/hooks/useContacts';
import { useMyListLinkAccess } from '@/hooks/useLists';
import { useMyAudiences } from '@/hooks/useMyAudiences';
import { useWishes } from '@/hooks/useWishes';
import { seesSomething } from '@/lib/audience';
import { errorKey } from '@/lib/api/errors';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

type AfterAcceptProps = {
  // Who invited, and the contact that "Accept" made.
  name: string;
  connectionId: string;
  onDone: () => void;
};

// Connecting shares nothing by itself, so it is said what the new contact can see, and sharing
// is offered. What was shared with all contacts before reaches them at once, and is not denied.
export function AfterAccept({ name, connectionId, onDone }: AfterAcceptProps) {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const { userId } = useAuth();
  const contacts = useContacts();
  const wishes = useWishes(userId);
  const audiences = useMyAudiences(wishes.data ?? [], wishes);
  const access = useMyListLinkAccess();
  const [shared, setShared] = useState<string>();

  const person = contacts.data?.find(({ id }) => id === connectionId)?.person;
  const { facts } = audiences;
  const error = wishes.error ?? audiences.error ?? access.error;
  const retry = () => void Promise.all([wishes.refetch(), audiences.refetch(), access.refetch()]);
  // They have ended the contact since: the reads are in, and it is not there.
  const ended = !person && contacts.isSuccess && contacts.fetchStatus === 'idle';
  if (ended) {
    return (
      <Empty
        text={t('invite.ended', { name })}
        action={{ label: t('actions.done'), onPress: onDone }}
      />
    );
  }

  const sharedText = () => {
    // Neither is claimed from old data, or while a sharing is being written.
    if (!person || !facts || !access.isSuccess || access.fetchStatus !== 'idle') {
      return t('invite.checking', { name });
    }
    const sees = seesSomething(person.id, wishes.data ?? [], facts, access.data);
    return t(sees ? 'invite.alreadyShared' : 'invite.nothingShared', { name });
  };

  return (
    <>
      <Empty title={t('invite.accepted')} text={t('invite.acceptedText', { name })} />
      <Card padded>
        {error ? (
          <Notice
            kind="error"
            text={t(errorKey(error))}
            action={{ label: t('actions.retry'), onPress: retry }}
          />
        ) : (
          <Text style={[styles.text, { color: colors.ink }]}>{sharedText()}</Text>
        )}
        {audiences.lists.data?.map((list) => (
          <Button
            key={list.id}
            label={t('share.shareMain', { name: list.title ?? t('wishes.main') })}
            variant="secondary"
            onPress={() => setShared(list.id)}
          />
        ))}
      </Card>
      <Button label={t('actions.done')} onPress={onDone} />
      {shared && <ShareSheet key={shared} listId={shared} onClose={() => setShared(undefined)} />}
    </>
  );
}

const styles = StyleSheet.create({
  text: typography.body,
});

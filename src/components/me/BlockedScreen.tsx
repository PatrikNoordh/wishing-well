import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Empty, ErrorState, Loading } from '@/components/States';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { ListRow } from '@/components/ui/ListRow';
import { ReadNotice } from '@/components/ui/ReadNotice';
import { Screen } from '@/components/ui/Screen';
import { Toast, type ToastProps } from '@/components/ui/Toast';
import { useNotice } from '@/contexts/NoticeContext';
import { useBlockedPeople, useUnblockPerson } from '@/hooks/useBlocks';
import { useGoBack } from '@/hooks/useGoBack';
import { useIsInFront } from '@/hooks/useIsInFront';
import { errorKey } from '@/lib/api/errors';
import type { BlockedPerson } from '@/lib/api/types';

// The people I have blocked, by name alone, and the way to let one of them in again.
export function BlockedScreen() {
  const { t } = useTranslation();
  const goBack = useGoBack();
  const tell = useNotice();
  const isInFront = useIsInFront();
  const blocked = useBlockedPeople();
  const unblock = useUnblockPerson();
  const [asking, setAsking] = useState<BlockedPerson>();
  const [toast, setToast] = useState<ToastProps['toast']>(null);
  const retry = () => void blocked.refetch();

  const onUnblock = async ({ user_id, display_name: name }: BlockedPerson) => {
    try {
      // Not mutate(): its callbacks are dropped with the screen.
      await unblock.mutateAsync(user_id);
    } catch (failure) {
      const text = `${t('blocked.notUnblocked', { name })} ${t(errorKey(failure))}`;
      if (isInFront()) setToast({ message: text, tone: 'error' });
      else tell(text);
    }
  };

  const body = () => {
    if (!blocked.data) {
      return blocked.error ? (
        <ErrorState text={t(errorKey(blocked.error))} onRetry={retry} />
      ) : (
        <Loading shape="rows" />
      );
    }
    return (
      <>
        {blocked.error && <ReadNotice error={blocked.error} onRetry={retry} />}
        {blocked.data.length === 0 ? (
          <Empty text={t('blocked.empty')} />
        ) : (
          <Card padded>
            {blocked.data.map((person) => (
              // "Unblock" is under the name: beside it, large text breaks the name.
              <View key={person.user_id}>
                <ListRow
                  title={person.display_name}
                  leading={<Avatar name={person.display_name} id={person.user_id} />}
                />
                <View style={styles.action}>
                  <Button
                    label={t('blocked.unblock')}
                    accessibilityLabel={t('blocked.unblockNamed', { name: person.display_name })}
                    variant="ghost"
                    size="small"
                    // One at a time: the other rows wait for the one on its way.
                    loading={unblock.isPending && unblock.variables === person.user_id}
                    disabled={unblock.isPending}
                    onPress={() => setAsking(person)}
                  />
                </View>
              </View>
            ))}
          </Card>
        )}
      </>
    );
  };

  return (
    <Screen
      title={t('blocked.title')}
      onBack={goBack}
      overlay={<Toast toast={toast} onDismiss={() => setToast(null)} />}
    >
      {body()}
      {asking && (
        <Dialog
          visible
          title={t('blocked.unblockTitle', { name: asking.display_name })}
          text={t('blocked.unblockText')}
          confirmLabel={t('blocked.unblock')}
          onCancel={() => setAsking(undefined)}
          onConfirm={() => {
            setAsking(undefined);
            void onUnblock(asking);
          }}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  action: { alignSelf: 'flex-end' },
});

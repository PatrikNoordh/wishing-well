import { useRouter } from 'expo-router';
import ShoppingBag from 'lucide-react-native/icons/shopping-bag';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View, StyleSheet, Text } from 'react-native';

import { PullToRefresh } from '@/components/PullToRefresh';
import { Empty, ErrorState, Loading } from '@/components/States';
import { Avatar } from '@/components/ui/Avatar';
import { Icon } from '@/components/ui/Icon';
import { ListRow } from '@/components/ui/ListRow';
import { Notice } from '@/components/ui/Notice';
import { ReadNotice } from '@/components/ui/ReadNotice';
import { Screen } from '@/components/ui/Screen';
import { Toast, type ToastProps } from '@/components/ui/Toast';
import { useBought } from '@/hooks/useBought';
import { useReadOnReturn } from '@/hooks/useReadOnReturn';
import { useIsReserving, useMyReservations } from '@/hooks/useReservations';
import { useReserveActions } from '@/hooks/useReserveControls';
import { errorKey } from '@/lib/api/errors';
import type { MyReservation } from '@/lib/api/reservations';
import type { Profile } from '@/lib/api/types';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

import { ReservedWishCard } from './ReservedWishCard';

type Group = { owner: Profile; rows: MyReservation[] };

// By person, by name. A wish whose owner cannot be read is one that cannot be seen either.
function byOwner(rows: MyReservation[]): Group[] {
  const groups = new Map<string, Group>();
  for (const row of rows) {
    if (!row.owner) continue;
    const group = groups.get(row.owner.id) ?? { owner: row.owner, rows: [] };
    group.rows.push(row);
    groups.set(row.owner.id, group);
  }
  return [...groups.values()].sort((a, b) =>
    a.owner.display_name.localeCompare(b.owner.display_name),
  );
}

// What I am buying, as a shopping list. A wish that cannot be seen any more is left out without
// a word, whatever the reason.
export function ReservedScreen() {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const router = useRouter();
  const reserved = useMyReservations();
  const retry = () => void reserved.refetch();
  const [toast, setToast] = useState<ToastProps['toast']>(null);
  const showError = (message: string) => setToast({ message, tone: 'error' });
  // Up here: an undone wish leaves the list, and its card with it, before all is said.
  const actions = useReserveActions(showError);
  const reserving = useIsReserving();
  const bought = useBought();
  // Off while a reservation is on its way, and until what is taken has been read after it.
  const undoDisabled = reserving || !reserved.isSuccess || reserved.isFetching;
  useReadOnReturn();

  const body = () => {
    if (!reserved.data) {
      return reserved.error ? (
        <ErrorState text={t(errorKey(reserved.error))} onRetry={retry} />
      ) : (
        <Loading shape="rows" />
      );
    }
    const groups = byOwner(reserved.data);
    return (
      <>
        {reserved.error && <ReadNotice error={reserved.error} onRetry={retry} />}
        {groups.length === 0 && (
          <Empty
            illustration={<Icon icon={ShoppingBag} size="xlarge" />}
            title={t('reserved.empty')}
            text={t('reserved.emptyHint')}
          />
        )}
        {groups.length > 0 &&
          (bought.readable ? (
            <Text style={[styles.note, { color: colors.ink }]}>{t('reserved.boughtNote')}</Text>
          ) : (
            <Notice kind="error" text={t('reserved.boughtUnread')} />
          ))}
        {groups.map(({ owner, rows }) => (
          <View key={owner.id} style={styles.group}>
            <ListRow
              title={owner.display_name}
              leading={<Avatar name={owner.display_name} id={owner.id} />}
              onPress={() =>
                router.navigate({ pathname: '/person/[id]', params: { id: owner.id } })
              }
            />
            {rows.map((row) => (
              <ReservedWishCard
                key={row.wish_id}
                wish={row.wish}
                bought={bought.readable ? bought.isBought(row) : undefined}
                onBought={(next) => {
                  const notSaved = t('reserved.boughtNotSaved');
                  if (!bought.setBought(row, next, reserved.data ?? [])) showError(notSaved);
                  // What else is being told stays.
                  else setToast((told) => (told?.message === notSaved ? null : told));
                }}
                undoDisabled={undoDisabled}
                onUndo={() => actions.undo(row.wish)}
              />
            ))}
          </View>
        ))}
      </>
    );
  };

  return (
    <Screen
      title={t('tabs.reserved')}
      overlay={<Toast toast={toast} onDismiss={() => setToast(null)} />}
      refreshControl={<PullToRefresh />}
    >
      {body()}
    </Screen>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.space3 },
  note: typography.caption,
});

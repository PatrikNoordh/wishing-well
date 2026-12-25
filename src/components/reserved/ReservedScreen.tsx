import { useRouter } from 'expo-router';
import ShoppingBag from 'lucide-react-native/icons/shopping-bag';
import { useTranslation } from 'react-i18next';
import { View, StyleSheet } from 'react-native';

import { PullToRefresh } from '@/components/PullToRefresh';
import { Empty, ErrorState, Loading } from '@/components/States';
import { Avatar } from '@/components/ui/Avatar';
import { Icon } from '@/components/ui/Icon';
import { ListRow } from '@/components/ui/ListRow';
import { ReadNotice } from '@/components/ui/ReadNotice';
import { Screen } from '@/components/ui/Screen';
import { useReadOnReturn } from '@/hooks/useReadOnReturn';
import { useMyReservations } from '@/hooks/useReservations';
import { errorKey } from '@/lib/api/errors';
import type { MyReservation } from '@/lib/api/reservations';
import type { Profile } from '@/lib/api/types';
import { spacing } from '@/theme/spacing';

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

// What I am buying, as a shopping list. "Bought" and undoing from here come with WISH-17.
export function ReservedScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const reserved = useMyReservations();
  const retry = () => void reserved.refetch();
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
        {groups.map(({ owner, rows }) => (
          <View key={owner.id} style={styles.group}>
            <ListRow
              title={owner.display_name}
              leading={<Avatar name={owner.display_name} id={owner.id} />}
              onPress={() =>
                router.navigate({ pathname: '/person/[id]', params: { id: owner.id } })
              }
            />
            {rows.map(({ wish }) => (
              <ReservedWishCard key={wish.id} wish={wish} />
            ))}
          </View>
        ))}
      </>
    );
  };

  return (
    <Screen title={t('tabs.reserved')} refreshControl={<PullToRefresh />}>
      {body()}
    </Screen>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.space3 },
});

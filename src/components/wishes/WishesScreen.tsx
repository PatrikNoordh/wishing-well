import { useRouter } from 'expo-router';
import Camera from 'lucide-react-native/icons/camera';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Empty, ErrorState, Loading } from '@/components/States';
import { Avatar } from '@/components/ui/Avatar';
import { Icon } from '@/components/ui/Icon';
import { ListHeader } from '@/components/ui/ListHeader';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { useAuth } from '@/contexts/AuthContext';
import { useMyAudiences } from '@/hooks/useMyAudiences';
import { useProfile } from '@/hooks/useProfile';
import { useWishes } from '@/hooks/useWishes';
import { ApiError, errorKey } from '@/lib/api/errors';
import { TWO_COLUMN_MIN_WIDTH } from '@/lib/constants';
import { spacing } from '@/theme/spacing';

import { CategoryChips } from './CategoryChips';
import { useAudienceText } from './useAudienceText';
import { WishGridItem } from './WishGridItem';

// The signed-in person's own wishes: "All", or one category of it. Nothing here reads or shows
// reservations: the owner never learns of one.
export function WishesScreen({ categoryId }: { categoryId?: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { userId } = useAuth();
  const { width, fontScale } = useWindowDimensions();
  const audienceText = useAudienceText();
  const profile = useProfile(userId);
  const wishes = useWishes(userId);
  const audiences = useMyAudiences(wishes.data ?? [], wishes);
  const { lists, items } = audiences;

  const columns = width / fontScale >= TWO_COLUMN_MIN_WIDTH ? 2 : 1;
  // A category that is gone leaves "All" in its place.
  const selected =
    lists.data?.find((list) => list.id === categoryId) ?? lists.data?.find((list) => list.is_main);
  const loaded =
    selected && wishes.data && items.data
      ? selected.is_main
        ? wishes.data
        : wishes.data.filter((wish) =>
            items.data.some((item) => item.list_id === selected.id && item.wish_id === wish.id),
          )
      : undefined;
  const error = wishes.error ?? audiences.error;
  const sharing = selected && audiences.listOf(selected);

  const retry = () => void Promise.all([wishes.refetch(), audiences.refetch()]);
  const addWish = () =>
    router.navigate({
      pathname: '/add',
      params: selected && !selected.is_main ? { category: selected.id } : undefined,
    });

  const header = (
    <View style={styles.header}>
      <ListHeader
        title={selected?.title ?? t('wishes.main')}
        sharing={sharing && audienceText.sharing(sharing)}
        trailing={
          profile.data && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('tabs.me')}
              onPress={() => router.navigate('/me')}
              style={styles.avatar}
            >
              <Avatar name={profile.data.display_name} id={userId} />
            </Pressable>
          )
        }
      />
      {lists.data && selected && (
        <CategoryChips
          lists={lists.data}
          selectedId={selected.id}
          onSelect={(category) => router.setParams({ category })}
        />
      )}
      {/* What was loaded before stays, with a note that it may be old. */}
      {loaded && error && (
        <Notice
          kind={error instanceof ApiError && error.code === 'network' ? 'quiet' : 'error'}
          text={
            error instanceof ApiError && error.code === 'network'
              ? t('wishes.offline')
              : t(errorKey(error))
          }
          action={{ label: t('actions.retry'), onPress: retry }}
        />
      )}
    </View>
  );

  const nothing = () => {
    if (!loaded) {
      return error ? <ErrorState text={t(errorKey(error))} onRetry={retry} /> : <Loading />;
    }
    const isMain = selected?.is_main;
    return (
      <Empty
        illustration={<Icon icon={Camera} size="xlarge" />}
        title={isMain ? t('wishes.firstTitle') : undefined}
        text={isMain ? t('app.slogan') : t('wishes.emptyCategory')}
        action={{ label: t('wishes.snap'), icon: Camera, onPress: addWish }}
      />
    );
  };

  return (
    <Screen scroll={false} padded={false}>
      <FlatList
        // FlatList cannot change its number of columns in place.
        key={columns}
        numColumns={columns}
        data={loaded ?? []}
        keyExtractor={(wish) => wish.id}
        renderItem={({ item }) => (
          <View testID="wish-cell" style={columns === 2 ? styles.half : styles.full}>
            <WishGridItem wish={item} audience={audiences.wishOf(item)} />
          </View>
        )}
        ListHeaderComponent={header}
        ListEmptyComponent={nothing()}
        columnWrapperStyle={columns === 2 ? styles.columns : undefined}
        contentContainerStyle={styles.content}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.space4, paddingBottom: spacing.space8, gap: spacing.space3 },
  header: { gap: spacing.space3 },
  columns: { gap: spacing.space3 },
  // Half the row each, also when the last one is alone.
  half: { width: '48%', flexGrow: 0 },
  full: { width: '100%' },
  avatar: {
    minWidth: spacing.space12,
    minHeight: spacing.space12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

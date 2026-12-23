import { useRouter } from 'expo-router';
import Camera from 'lucide-react-native/icons/camera';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Empty, ErrorState, Loading } from '@/components/States';
import { Avatar } from '@/components/ui/Avatar';
import { Icon } from '@/components/ui/Icon';
import { ListHeader } from '@/components/ui/ListHeader';
import { ReadNotice } from '@/components/ui/ReadNotice';
import { Screen } from '@/components/ui/Screen';
import { WishGrid } from '@/components/ui/WishGrid';
import { useAuth } from '@/contexts/AuthContext';
import { useMyAudiences } from '@/hooks/useMyAudiences';
import { useProfile } from '@/hooks/useProfile';
import { useWishes } from '@/hooks/useWishes';
import { errorKey } from '@/lib/api/errors';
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
  const audienceText = useAudienceText();
  const profile = useProfile(userId);
  const wishes = useWishes(userId);
  const audiences = useMyAudiences(wishes.data ?? [], wishes);
  const { lists, items } = audiences;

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
          allLabel={t('wishes.main')}
          categories={lists.data.filter((list) => !list.is_main)}
          selectedId={selected.is_main ? undefined : selected.id}
          onSelect={(category) => router.setParams({ category })}
        />
      )}
      {loaded && error && <ReadNotice error={error} onRetry={retry} />}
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
      <WishGrid
        wishes={loaded ?? []}
        renderWish={(wish) => <WishGridItem wish={wish} audience={audiences.wishOf(wish)} />}
        header={header}
        empty={nothing()}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: spacing.space3 },
  avatar: {
    minWidth: spacing.space12,
    minHeight: spacing.space12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

import { useRouter } from 'expo-router';
import Camera from 'lucide-react-native/icons/camera';
import Ellipsis from 'lucide-react-native/icons/ellipsis-vertical';
import ListChecks from 'lucide-react-native/icons/list-checks';
import Share from 'lucide-react-native/icons/share-2';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { CategorySheets, type OpenCategorySheet } from '@/components/categories/CategorySheets';
import { PullToRefresh } from '@/components/PullToRefresh';
import { ShareSheet } from '@/components/sharing/ShareSheet';
import { SharingHint } from '@/components/sharing/SharingHint';
import { WishShareSheet } from '@/components/sharing/WishShareSheet';
import { Empty, ErrorState, Loading } from '@/components/States';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { ListHeader } from '@/components/ui/ListHeader';
import { ReadNotice } from '@/components/ui/ReadNotice';
import { Screen } from '@/components/ui/Screen';
import { WishGrid } from '@/components/ui/WishGrid';
import { useAuth } from '@/contexts/AuthContext';
import { useMyAudiences } from '@/hooks/useMyAudiences';
import { useProfile } from '@/hooks/useProfile';
import { useReadOnReturn } from '@/hooks/useReadOnReturn';
import { useWishes } from '@/hooks/useWishes';
import { errorKey } from '@/lib/api/errors';
import { spacing } from '@/theme/spacing';

import { CategoryChips } from './CategoryChips';
import { useAudienceText } from './useAudienceText';
import { MyWishCard } from './MyWishCard';

// The signed-in person's own wishes: "All", or one category of it. Nothing here reads or shows
// reservations: the owner never learns of one.
export function WishesScreen({ categoryId }: { categoryId?: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { userId } = useAuth();
  const audienceText = useAudienceText();
  useReadOnReturn();
  const profile = useProfile(userId);
  const wishes = useWishes(userId);
  const audiences = useMyAudiences(wishes.data ?? [], wishes);
  const { lists, items } = audiences;
  const [open, setOpen] = useState<OpenCategorySheet>();
  // The list whose sharing is open.
  const [shared, setShared] = useState<string>();
  // The wish whose sharing is open.
  const [sharedWish, setSharedWish] = useState<string>();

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
  const sharing = selected && audiences.lineOf(selected);
  const category = selected && !selected.is_main ? selected : undefined;

  const main = lists.data?.find((list) => list.is_main);
  // Said of new wishes only while no list shares anything. While that is being read again or
  // written the card keeps its place and says nothing, so the wishes under it do not move.
  const sharesNothing = lists.data?.every((list) => list.share === 'private') && !lists.isError;
  const fresh = !audiences.writing && lists.fetchStatus === 'idle';

  const retry = () => void Promise.all([wishes.refetch(), audiences.refetch()]);
  const addWish = () =>
    router.navigate({
      pathname: '/add',
      params: category && { category: category.id },
    });

  const header = (
    <View style={styles.header}>
      <ListHeader
        title={selected?.title ?? t('wishes.main')}
        sharing={sharing && audienceText.sharing(sharing)}
        onPressSharing={selected && (() => setShared(selected.id))}
        trailing={
          <>
            {category && (
              <IconButton
                icon={Ellipsis}
                label={t('category.menu', { name: category.title })}
                onPress={() => setOpen({ kind: 'menu', category })}
              />
            )}
            {profile.data && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('tabs.me')}
                onPress={() => router.navigate('/me')}
                style={styles.avatar}
              >
                <Avatar name={profile.data.display_name} id={userId} />
              </Pressable>
            )}
          </>
        }
      />
      {lists.data && selected && (
        <CategoryChips
          allLabel={t('wishes.main')}
          categories={lists.data.filter((list) => !list.is_main)}
          selectedId={selected.is_main ? undefined : selected.id}
          onSelect={(category) => router.setParams({ category })}
          onMenu={(pressed) => setOpen({ kind: 'menu', category: pressed })}
          onNew={() => setOpen({ kind: 'new' })}
        />
      )}
      {selected && (
        <View style={styles.actions}>
          <Button
            label={t('sharing.share')}
            icon={Share}
            variant="secondary"
            size="small"
            onPress={() => setShared(selected.id)}
          />
          {category && (
            <Button
              label={t('category.choose')}
              icon={ListChecks}
              variant="secondary"
              size="small"
              onPress={() => setOpen({ kind: 'choose', category })}
            />
          )}
        </View>
      )}
      {main && sharesNothing && !category && !!loaded?.length && (
        <SharingHint unsaid={!fresh} onShare={() => setShared(main.id)} />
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
        renderWish={(wish) => (
          <MyWishCard
            wish={wish}
            audience={audiences.wishOf(wish)}
            onShare={() => setSharedWish(wish.id)}
          />
        )}
        header={header}
        empty={nothing()}
        refreshControl={<PullToRefresh />}
      />
      <CategorySheets
        open={open}
        onOpen={setOpen}
        onCreated={(made) => router.setParams({ category: made.id })}
        onShare={(list) => setShared(list.id)}
      />
      {shared && <ShareSheet key={shared} listId={shared} onClose={() => setShared(undefined)} />}
      {sharedWish && (
        <WishShareSheet
          key={sharedWish}
          wishId={sharedWish}
          onClose={() => setSharedWish(undefined)}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: spacing.space3 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.space2 },
  avatar: {
    minWidth: spacing.space12,
    minHeight: spacing.space12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

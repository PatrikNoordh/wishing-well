import { useRouter } from 'expo-router';
import ExternalLink from 'lucide-react-native/icons/external-link';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { Empty, ErrorState, Loading } from '@/components/States';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { WishPhoto } from '@/components/ui/WishPhoto';
import { useAuth } from '@/contexts/AuthContext';
import { useFormatPrice } from '@/hooks/useFormatPrice';
import { useMyAudiences } from '@/hooks/useMyAudiences';
import { usePhotoUrl } from '@/hooks/usePhotos';
import { useWish } from '@/hooks/useWishes';
import { errorKey } from '@/lib/api/errors';
import type { Wish } from '@/lib/api/types';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

import { useAudienceText } from './useAudienceText';

type DetailsProps = { wish: Wish; read: ReturnType<typeof useWish> };

function Details({ wish, read }: DetailsProps) {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const price = useFormatPrice();
  const audienceText = useAudienceText();
  const photo = usePhotoUrl(wish.image_path);
  const audiences = useMyAudiences([wish], read);
  const [linkFailed, setLinkFailed] = useState(false);

  const audience = audiences.wishOf(wish);
  const categories = (audiences.lists.data ?? [])
    .filter((list) =>
      audiences.items.data?.some((item) => item.wish_id === wish.id && item.list_id === list.id),
    )
    .map((list) => list.title);
  const { url } = wish;
  const error = read.error ?? audiences.error;
  const retry = () => void Promise.all([read.refetch(), audiences.refetch()]);

  const openShop = (address: string) => {
    setLinkFailed(false);
    Linking.openURL(address).catch(() => setLinkFailed(true));
  };

  return (
    <>
      <Card>
        <WishPhoto uri={photo.data} label={audienceText.label(audience)} />
      </Card>
      <View style={styles.text}>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.ink }]}>
          {wish.title}
        </Text>
        {(wish.price !== null || wish.store_name) && (
          <View style={styles.meta}>
            {wish.price !== null && (
              <Text style={[styles.price, { color: colors.ink }]}>{price(wish)}</Text>
            )}
            {wish.store_name && (
              <Text style={[styles.body, { color: colors.ink }]}>{wish.store_name}</Text>
            )}
          </View>
        )}
        {wish.note && <Text style={[styles.body, { color: colors.ink }]}>{wish.note}</Text>}
        {categories.length > 0 && (
          <Text style={[styles.body, { color: colors.ink }]}>
            {t('wish.categories', { names: categories.join(', ') })}
          </Text>
        )}
      </View>
      {error && (
        <Notice
          kind="error"
          text={t(errorKey(error))}
          action={{ label: t('actions.retry'), onPress: retry }}
        />
      )}
      {url && (
        <Button
          label={t('wish.openInShop')}
          icon={ExternalLink}
          variant="secondary"
          onPress={() => openShop(url)}
        />
      )}
      {linkFailed && <Notice kind="error" text={t('wish.openFailed')} />}
    </>
  );
}

// One of the signed-in person's own wishes. Someone else's is as gone as a removed one.
export function WishScreen({ wishId }: { wishId?: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { userId } = useAuth();
  // No wish has an empty id, so a broken address finds nothing.
  const wish = useWish(wishId ?? '');
  const mine = wish.data?.owner_id === userId ? wish.data : undefined;

  const body = () => {
    if (mine) return <Details wish={mine} read={wish} />;
    if (wish.data !== undefined) {
      return <Empty title={t('wish.goneTitle')} text={t('wish.goneText')} />;
    }
    if (wish.error) {
      return <ErrorState text={t(errorKey(wish.error))} onRetry={() => void wish.refetch()} />;
    }
    return <Loading shape="rows" />;
  };

  return (
    <Screen onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}>
      {body()}
    </Screen>
  );
}

const styles = StyleSheet.create({
  text: { gap: spacing.space2 },
  title: typography.title,
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: spacing.space2 },
  price: typography.price,
  body: typography.body,
});

import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Card } from '@/components/ui/Card';
import { WishPhoto } from '@/components/ui/WishPhoto';
import { ShopLink } from '@/components/wishes/ShopLink';
import { useFormatPrice } from '@/hooks/useFormatPrice';
import { usePhotoUrl } from '@/hooks/usePhotos';
import type { Wish } from '@/lib/api/types';
import { pressedScale, sizes } from '@/theme/sizes';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

// A wish I am buying: small photo, title, price, shop and the way there.
export function ReservedWishCard({ wish }: { wish: Wish }) {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const router = useRouter();
  const price = useFormatPrice();
  const photo = usePhotoUrl(wish.image_path);

  const name = [wish.title, price(wish), wish.store_name].filter(Boolean).join(', ');

  return (
    <Card padded>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={name}
        onPress={() => router.navigate({ pathname: '/person-wish/[id]', params: { id: wish.id } })}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={styles.photo}
        >
          <WishPhoto uri={photo.data} />
        </View>
        <View style={styles.text}>
          <Text style={[styles.title, { color: colors.ink }]}>{wish.title}</Text>
          {wish.price !== null && (
            <Text style={[styles.price, { color: colors.ink }]}>{price(wish)}</Text>
          )}
          {wish.store_name && (
            <Text style={[styles.shop, { color: colors.inkMuted }]}>{wish.store_name}</Text>
          )}
        </View>
      </Pressable>
      {wish.url && (
        <ShopLink
          url={wish.url}
          accessibilityLabel={t('reserved.openInShopNamed', { title: wish.title })}
        />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.space3 },
  pressed: { transform: [{ scale: pressedScale }] },
  photo: { width: sizes.thumbnail, alignSelf: 'flex-start' },
  text: { flex: 1, gap: spacing.space1 },
  title: typography.bodyStrong,
  price: typography.price,
  shop: typography.caption,
});

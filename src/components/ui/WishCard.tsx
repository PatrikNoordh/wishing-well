import { StyleSheet, Text, View } from 'react-native';

import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

import { Card } from './Card';
import { WishPhoto, type WishPhotoProps } from './WishPhoto';

export type WishCardProps = WishPhotoProps & {
  title: string;
  // Already formatted. A missing price or shop leaves no gap.
  price?: string;
  shop?: string;
  onPress: () => void;
};

// A wish in the grid. The card is read as one control, so its name says all of it.
export function WishCard({ title, price, shop, uri, label, onPress }: WishCardProps) {
  const { colors } = useAppTheme();
  const name = [title, price, shop, label?.accessibilityLabel].filter(Boolean).join(', ');

  return (
    <Card onPress={onPress} accessibilityLabel={name}>
      {/* The card's name says it all, so nothing in the photo is read on its own. */}
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <WishPhoto uri={uri} label={label} />
      </View>
      <View style={styles.body}>
        <Text numberOfLines={2} style={[styles.title, { color: colors.ink }]}>
          {title}
        </Text>
        {(price || shop) && (
          <View style={styles.meta}>
            {price && <Text style={[styles.price, { color: colors.ink }]}>{price}</Text>}
            {shop && <Text style={[styles.shop, { color: colors.inkMuted }]}>{shop}</Text>}
          </View>
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  body: { padding: spacing.space3, gap: spacing.space1 },
  title: typography.bodyStrong,
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: spacing.space2 },
  price: typography.price,
  shop: typography.caption,
});

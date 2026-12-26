import type { PropsWithChildren } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useFormatPrice } from '@/hooks/useFormatPrice';
import type { Wish } from '@/lib/api/types';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

// What a wish says on its own screen: title, price, shop and note. A missing one leaves no gap.
export function WishText({ wish, children }: PropsWithChildren<{ wish: Wish }>) {
  const { colors } = useAppTheme();
  const price = useFormatPrice();

  return (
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
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  text: { gap: spacing.space2 },
  title: typography.title,
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: spacing.space2 },
  price: typography.price,
  body: typography.body,
});

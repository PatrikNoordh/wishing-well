import { useRef, type ComponentRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { pressedScale } from '@/theme/sizes';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

import { Card } from './Card';
import { GlassLabel } from './GlassLabel';
import { WishPhoto, type WishPhotoProps } from './WishPhoto';

export type WishCardProps = WishPhotoProps & {
  title: string;
  // Already formatted. A missing price or shop leaves no gap.
  price?: string;
  shop?: string;
} &
  // What can be done with it stands below the card's button, as its own controls. Null keeps
  // the card as it will be once there is something. `labelButton` makes the glass label a
  // button of its own, beside the card's.
  (
    | {
        onPress: () => void;
        footer?: undefined;
        labelButton?: { accessibilityLabel: string; onPress: () => void };
      }
    | { onPress?: () => void; footer?: ReactNode; labelButton?: undefined }
  );

// A wish in the grid. What is on the card is read as one, so its name says all of it.
export function WishCard(props: WishCardProps) {
  const { title, price, shop, uri, label, status, onPress, footer, labelButton } = props;
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const photo = useRef<ComponentRef<typeof View>>(null);
  const name = [title, price, shop, label?.accessibilityLabel, status && t(`photo.${status}`)]
    .filter(Boolean)
    .join(', ');

  const content = (
    <>
      {/* The name says it all, so nothing in the photo is read on its own. */}
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <WishPhoto
          uri={uri}
          label={labelButton ? undefined : label}
          status={status}
          targetRef={photo}
        />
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
    </>
  );

  if (onPress && footer === undefined) {
    const card = (
      <Card onPress={onPress} accessibilityLabel={name}>
        {content}
      </Card>
    );
    if (!label || !labelButton) return card;
    // Over the card and not in it: a screen reader reads a button as one thing.
    return (
      <View>
        {card}
        <GlassLabel {...label} {...labelButton} blurTarget={photo} />
      </View>
    );
  }

  return (
    <Card>
      {/* Beside the footer and not around it: a screen reader reads a button as one thing. */}
      {onPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={name}
          onPress={onPress}
          style={({ pressed }) => pressed && styles.pressed}
        >
          {content}
        </Pressable>
      ) : (
        <View accessible accessibilityLabel={name}>
          {content}
        </View>
      )}
      {footer && <View style={styles.footer}>{footer}</View>}
    </Card>
  );
}

const styles = StyleSheet.create({
  pressed: { transform: [{ scale: pressedScale }] },
  footer: { paddingHorizontal: spacing.space3, paddingBottom: spacing.space3 },
  body: { padding: spacing.space3, gap: spacing.space1 },
  title: typography.bodyStrong,
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: spacing.space2 },
  price: typography.price,
  shop: typography.caption,
});

import type { PropsWithChildren } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { radii } from '@/theme/radii';
import { pressedScale } from '@/theme/sizes';
import { spacing } from '@/theme/spacing';
import { useAppTheme } from '@/theme/useAppTheme';

// A card that can be pressed needs a name. It is read as one control, so put other controls
// beside it, not inside it.
export type CardProps = PropsWithChildren<
  { padded?: boolean } & (
    | { onPress: () => void; accessibilityLabel: string }
    | { onPress?: undefined; accessibilityLabel?: undefined }
  )
>;

export function Card({ children, padded = false, onPress, accessibilityLabel }: CardProps) {
  const { colors, shadows } = useAppTheme();
  const look = [
    styles.card,
    padded && styles.padded,
    { backgroundColor: colors.surface, boxShadow: shadows.shadowCard },
  ];

  if (!onPress) return <View style={look}>{children}</View>;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [look, pressed && styles.pressed]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Clips a photo to the corners; the shadow is drawn outside and stays.
  card: { borderRadius: radii.radiusLg, overflow: 'hidden' },
  padded: { padding: spacing.space4, gap: spacing.space2 },
  pressed: { transform: [{ scale: pressedScale }] },
});

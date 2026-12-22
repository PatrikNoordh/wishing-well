import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { initials } from '@/lib/initials';
import type { ColorName } from '@/theme/colors';
import { radii } from '@/theme/radii';
import { sizes } from '@/theme/sizes';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

const FILLS: readonly ColorName[] = ['peach', 'successBg', 'honeyBg'];

export type AvatarProps = {
  name: string;
  // Keeps a person's colour when the name changes.
  id?: string;
};

// Decorative: the name is always written beside it, so screen readers skip it.
export function Avatar({ name, id = name }: AvatarProps) {
  const { colors } = useAppTheme();
  const { fontScale } = useWindowDimensions();
  // The circle grows with the system font, so the letters are never clipped.
  const size = sizes.avatar * Math.max(1, fontScale);
  const sum = Array.from(id).reduce((total, char) => total + (char.codePointAt(0) ?? 0), 0);

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.circle,
        { width: size, height: size, backgroundColor: colors[FILLS[sum % FILLS.length]] },
      ]}
    >
      <Text style={[styles.text, { color: colors.ink }]}>{initials(name)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center', borderRadius: radii.radiusFull },
  text: typography.bodyStrong,
});

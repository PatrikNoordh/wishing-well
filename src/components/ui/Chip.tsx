import type { LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { ColorName } from '@/theme/colors';
import { radii } from '@/theme/radii';
import { pressedScale, sizes } from '@/theme/sizes';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

import { Icon } from './Icon';

export type ChipProps = {
  label: string;
  onPress: () => void;
  onLongPress?: () => void;
  selected?: boolean;
  // No fill: for the chip that adds one.
  quiet?: boolean;
  icon?: LucideIcon;
};

export function Chip({ label, onPress, onLongPress, selected = false, quiet, icon }: ChipProps) {
  const { colors } = useAppTheme();
  // Selected and unselected differ in lightness, not in hue.
  const fill: ColorName | undefined = selected ? 'ink' : quiet ? undefined : 'surfaceSunken';
  const text: ColorName = selected ? 'bg' : quiet ? 'inkMuted' : 'ink';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      onLongPress={onLongPress}
      style={styles.target}
    >
      {({ pressed }) => (
        <View
          style={[
            styles.face,
            fill && { backgroundColor: colors[fill] },
            pressed && styles.pressed,
          ]}
        >
          {icon && <Icon icon={icon} color={text} size="small" />}
          <Text style={[styles.label, { color: colors[text] }]}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  target: { minWidth: spacing.space12, minHeight: spacing.space12, justifyContent: 'center' },
  face: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.space1,
    minHeight: sizes.controlSmall,
    paddingHorizontal: spacing.space4,
    paddingVertical: spacing.space1,
    borderRadius: radii.radiusFull,
  },
  pressed: { transform: [{ scale: pressedScale }] },
  label: typography.label,
});

import type { LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet } from 'react-native';

import type { ColorName } from '@/theme/colors';
import { radii } from '@/theme/radii';
import { pressedScale } from '@/theme/sizes';
import { spacing } from '@/theme/spacing';
import { useAppTheme } from '@/theme/useAppTheme';

import { Icon } from './Icon';

export type IconButtonProps = {
  icon: LucideIcon;
  // What it does, for screen readers: an icon alone says nothing.
  label: string;
  onPress: () => void;
  color?: ColorName;
  disabled?: boolean;
};

export function IconButton({
  icon,
  label,
  onPress,
  color = 'ink',
  disabled = false,
}: IconButtonProps) {
  const { colors } = useAppTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        pressed && [styles.pressed, { backgroundColor: colors.surfaceSunken }],
      ]}
    >
      <Icon icon={icon} color={disabled ? 'inkMuted' : color} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minWidth: spacing.space12,
    minHeight: spacing.space12,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.radiusFull,
  },
  pressed: { transform: [{ scale: pressedScale }] },
});

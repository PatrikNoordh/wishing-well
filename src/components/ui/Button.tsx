import type { LucideIcon } from 'lucide-react-native';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import type { ColorName } from '@/theme/colors';
import { radii } from '@/theme/radii';
import { borderWidths, pressedScale, sizes } from '@/theme/sizes';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

import { Icon } from './Icon';

export type ButtonProps = {
  label: string;
  // What a screen reader says, when the label alone does not tell which one this is.
  accessibilityLabel?: string;
  onPress: () => void;
  // One primary button per screen or sheet. Ghost is text only: never on the gradient's sage.
  variant?: keyof typeof VARIANTS;
  size?: 'default' | 'small';
  icon?: LucideIcon;
  // Shows a spinner and blocks a second press. Change the label to say what is happening.
  loading?: boolean;
  disabled?: boolean;
};

type Variant = { fill?: ColorName; pressedFill: ColorName; text: ColorName; border?: ColorName };

const VARIANTS = {
  primary: { fill: 'accent', pressedFill: 'accentPressed', text: 'onAccent' },
  secondary: {
    fill: 'surface',
    pressedFill: 'surfaceSunken',
    text: 'ink',
    border: 'lineStrong',
  },
  destructive: { fill: 'dangerBg', pressedFill: 'dangerBg', text: 'dangerText' },
  ghost: { pressedFill: 'surfaceSunken', text: 'accentText' },
} as const satisfies Record<string, Variant>;

export function Button({
  label,
  accessibilityLabel = label,
  onPress,
  variant = 'primary',
  size = 'default',
  icon,
  loading = false,
  disabled = false,
}: ButtonProps) {
  const { colors } = useAppTheme();
  const look: Variant = VARIANTS[variant];
  const textColor: ColorName = disabled ? 'inkMuted' : look.text;
  const isSmall = size === 'small';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={styles.target}
    >
      {({ pressed }) => {
        const fill = disabled ? 'surfaceSunken' : pressed ? look.pressedFill : look.fill;
        return (
          <View
            testID="button-face"
            style={[
              styles.face,
              isSmall && styles.small,
              fill && { backgroundColor: colors[fill] },
              look.border &&
                !disabled && {
                  borderColor: colors[look.border],
                  borderWidth: borderWidths.control,
                },
              pressed && styles.pressed,
            ]}
          >
            {loading ? (
              <ActivityIndicator color={colors[textColor]} />
            ) : (
              icon && <Icon icon={icon} color={textColor} size={isSmall ? 'small' : 'medium'} />
            )}
            <Text
              style={[styles.label, isSmall && styles.smallLabel, { color: colors[textColor] }]}
            >
              {label}
            </Text>
          </View>
        );
      }}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  target: { minHeight: spacing.space12, justifyContent: 'center' },
  face: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.space2,
    minHeight: spacing.space13,
    paddingHorizontal: spacing.space6,
    paddingVertical: spacing.space2,
    borderRadius: radii.radiusFull,
  },
  small: { minHeight: sizes.controlSmall, paddingHorizontal: spacing.space4 },
  pressed: { transform: [{ scale: pressedScale }] },
  label: { ...typography.bodyStrong, flexShrink: 1, textAlign: 'center' },
  smallLabel: typography.label,
});

import { BlurView } from 'expo-blur';
import type { LucideIcon } from 'lucide-react-native';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { radii } from '@/theme/radii';
import { borderWidths, glass } from '@/theme/sizes';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

import { Icon } from './Icon';

export type GlassLabelProps = {
  icon: LucideIcon;
  text: string;
  // What a screen reader says in place of the text alone.
  accessibilityLabel: string;
  // The BlurTargetView behind the label, which Android needs to blur anything.
  blurTarget: ComponentProps<typeof BlurView>['blurTarget'];
  // Opens "Who can see this?". The button is 48 dp to touch, larger than what is drawn.
  onPress?: () => void;
  disabled?: boolean;
};

// Who sees a wish, on its photo. For the owner only. The fill alone is readable where the
// phone cannot blur.
export function GlassLabel({
  icon,
  text,
  accessibilityLabel,
  blurTarget,
  onPress,
  disabled,
}: GlassLabelProps) {
  const { colors, isDark } = useAppTheme();

  const pill = (
    <View
      accessible={!onPress}
      accessibilityLabel={onPress ? undefined : accessibilityLabel}
      style={[styles.pill, !onPress && styles.corner, { borderColor: colors.glassLine }]}
    >
      <BlurView
        blurTarget={blurTarget}
        blurMethod="dimezisBlurViewSdk31Plus"
        intensity={glass.blurIntensity}
        tint={isDark ? 'dark' : 'light'}
        style={StyleSheet.absoluteFill}
      />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.glass }]} />
      <Icon icon={icon} size="small" />
      <Text numberOfLines={1} style={[styles.text, { color: colors.ink }]}>
        {text}
      </Text>
    </View>
  );

  if (!onPress) return pill;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      disabled={disabled}
      style={styles.button}
    >
      {pill}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  corner: { position: 'absolute', top: spacing.space2, left: spacing.space2, maxWidth: '90%' },
  // The corner of the photo, with room around the pill: Android gives no touch outside a view.
  button: {
    position: 'absolute',
    top: 0,
    left: 0,
    maxWidth: '95%',
    minWidth: spacing.space12,
    minHeight: spacing.space12,
    alignItems: 'flex-start',
    padding: spacing.space2,
  },
  pill: {
    minHeight: glass.labelHeight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space1,
    paddingHorizontal: spacing.space2,
    borderRadius: radii.radiusFull,
    borderWidth: borderWidths.hairline,
    overflow: 'hidden',
  },
  text: { ...typography.caption, flexShrink: 1 },
});

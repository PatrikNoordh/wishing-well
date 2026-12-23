import { BlurView } from 'expo-blur';
import type { LucideIcon } from 'lucide-react-native';
import type { ComponentProps } from 'react';
import { StyleSheet, Text, View } from 'react-native';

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
};

// Who sees a wish, on its photo. For the owner only, and not a button yet (WISH-33). The fill
// alone is readable where the phone cannot blur.
export function GlassLabel({ icon, text, accessibilityLabel, blurTarget }: GlassLabelProps) {
  const { colors, isDark } = useAppTheme();

  return (
    <View
      accessible
      accessibilityLabel={accessibilityLabel}
      style={[styles.pill, { borderColor: colors.glassLine }]}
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
}

const styles = StyleSheet.create({
  pill: {
    position: 'absolute',
    top: spacing.space2,
    left: spacing.space2,
    maxWidth: '90%',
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

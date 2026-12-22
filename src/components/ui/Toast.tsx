import { useEffect, useEffectEvent } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text } from 'react-native';

import { TOAST_DURATION_MS } from '@/lib/constants';
import type { ColorName } from '@/theme/colors';
import { radii } from '@/theme/radii';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

const TONES = {
  default: { fill: 'peach', text: 'ink' },
  quiet: { fill: 'honeyBg', text: 'honeyText' },
  error: { fill: 'dangerBg', text: 'dangerText' },
} as const satisfies Record<string, { fill: ColorName; text: ColorName }>;

export type ToastProps = {
  // null shows nothing. Keep it in state: a new object starts the time over, also with the
  // same message.
  toast: { message: string; tone?: keyof typeof TONES } | null;
  // Called after a while, or on a tap: set the toast to null.
  onDismiss: () => void;
};

// Sits at the bottom of its parent: give it to a Screen as its `overlay`. A Sheet covers it,
// so feedback for something done in a sheet goes inside the sheet instead.
export function Toast({ toast, onDismiss }: ToastProps) {
  const { colors, shadows } = useAppTheme();
  const dismiss = useEffectEvent(onDismiss);

  useEffect(() => {
    if (!toast) return;
    AccessibilityInfo.announceForAccessibility(toast.message);
    const timer = setTimeout(() => dismiss(), TOAST_DURATION_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  if (!toast) return null;
  const { message, tone = 'default' } = toast;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={message}
      onPress={onDismiss}
      style={[
        styles.toast,
        { backgroundColor: colors[TONES[tone].fill], boxShadow: shadows.shadowCard },
      ]}
    >
      <Text style={[styles.text, { color: colors[TONES[tone].text] }]}>{message}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    left: spacing.space4,
    right: spacing.space4,
    // Above the tab bar's camera button, which rises into the screen.
    bottom: spacing.space8,
    minHeight: spacing.space13,
    justifyContent: 'center',
    paddingHorizontal: spacing.space4,
    paddingVertical: spacing.space3,
    borderRadius: radii.radiusMd,
  },
  text: typography.label,
});

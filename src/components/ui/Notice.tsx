import CircleAlert from 'lucide-react-native/icons/circle-alert';
import CloudOff from 'lucide-react-native/icons/cloud-off';
import { StyleSheet, Text, View } from 'react-native';

import type { ColorName } from '@/theme/colors';
import { radii } from '@/theme/radii';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

import { Button } from './Button';
import { Icon } from './Icon';

const KINDS = {
  error: { fill: 'dangerBg', text: 'dangerText', icon: CircleAlert },
  quiet: { fill: 'honeyBg', text: 'honeyText', icon: CloudOff },
} as const satisfies Record<string, { fill: ColorName; text: ColorName; icon: typeof CloudOff }>;

export type NoticeProps = {
  // "quiet" for offline and data that may be old.
  kind: keyof typeof KINDS;
  text: string;
  action?: { label: string; onPress: () => void };
};

// A line of feedback inside a screen, in the flow of its content.
export function Notice({ kind, text, action }: NoticeProps) {
  const { colors } = useAppTheme();
  const look = KINDS[kind];

  return (
    <View style={[styles.notice, { backgroundColor: colors[look.fill] }]}>
      <View style={styles.message}>
        <Icon icon={look.icon} color={look.text} />
        <Text
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={[styles.text, { color: colors[look.text] }]}
        >
          {text}
        </Text>
      </View>
      {action && (
        <Button label={action.label} variant="secondary" size="small" onPress={action.onPress} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  notice: { gap: spacing.space2, padding: spacing.space3, borderRadius: radii.radiusMd },
  message: { flexDirection: 'row', alignItems: 'center', gap: spacing.space3 },
  text: { ...typography.label, flex: 1 },
});

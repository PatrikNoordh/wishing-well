import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

import { Icon } from './Icon';

export type ListHeaderProps = {
  title: string;
  // Who the list is shared with. Changing it comes with WISH-13.
  sharing?: { icon: LucideIcon; text: string };
  // Beside the title, such as the avatar that opens Me.
  trailing?: ReactNode;
};

export function ListHeader({ title, sharing, trailing }: ListHeaderProps) {
  const { colors } = useAppTheme();

  return (
    <View style={styles.header}>
      <View style={styles.text}>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.ink }]}>
          {title}
        </Text>
        {sharing && (
          <View style={styles.sharing}>
            <Icon icon={sharing.icon} color="ink" size="small" />
            <Text style={[styles.line, { color: colors.ink }]}>{sharing.text}</Text>
          </View>
        )}
      </View>
      {trailing}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.space3 },
  text: { flex: 1, gap: spacing.space1 },
  title: typography.display,
  sharing: { flexDirection: 'row', alignItems: 'center', gap: spacing.space1 },
  line: { ...typography.label, flexShrink: 1 },
});

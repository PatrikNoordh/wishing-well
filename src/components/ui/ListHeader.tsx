import type { LucideIcon } from 'lucide-react-native';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

import { Icon } from './Icon';

export type ListHeaderProps = {
  title: string;
  // Who the list is shared with.
  sharing?: { icon: LucideIcon; text: string };
  // Makes the sharing line a button that changes it, on my own lists.
  onPressSharing?: () => void;
  // Beside the title, such as the avatar that opens Me.
  trailing?: ReactNode;
};

export function ListHeader({ title, sharing, onPressSharing, trailing }: ListHeaderProps) {
  const { colors } = useAppTheme();
  const { t } = useTranslation();
  const line = sharing && (
    <>
      <Icon icon={sharing.icon} color="ink" size="small" />
      <Text style={[styles.line, { color: colors.ink }]}>{sharing.text}</Text>
    </>
  );

  return (
    <View style={styles.header}>
      <View style={styles.text}>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.ink }]}>
          {title}
        </Text>
        {sharing &&
          (onPressSharing ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('sharing.open', { name: title, who: sharing.text })}
              onPress={onPressSharing}
              style={[styles.sharing, styles.button]}
            >
              {line}
              <Icon icon={ChevronRight} color="ink" size="small" />
            </Pressable>
          ) : (
            <View style={styles.sharing}>{line}</View>
          ))}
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
  button: { alignSelf: 'flex-start', minHeight: spacing.space12 },
});

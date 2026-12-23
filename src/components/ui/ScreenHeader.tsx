import ChevronLeft from 'lucide-react-native/icons/chevron-left';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

import { IconButton } from './IconButton';

// The title of a screen and its back button. Nothing when there is neither. A screen with its
// own list puts it first in the list, so it scrolls away with the rest.
export function ScreenHeader({ title, onBack }: { title?: string; onBack?: () => void }) {
  const { colors } = useAppTheme();
  const { t } = useTranslation();

  if (!title && !onBack) return null;

  return (
    <View style={styles.header}>
      {onBack && <IconButton icon={ChevronLeft} label={t('actions.back')} onPress={onBack} />}
      {title ? (
        <Text accessibilityRole="header" style={[styles.title, { color: colors.ink }]}>
          {title}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.space2 },
  title: { ...typography.title, flexShrink: 1 },
});

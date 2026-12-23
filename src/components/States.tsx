import type { LucideIcon } from 'lucide-react-native';
import CircleAlert from 'lucide-react-native/icons/circle-alert';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { radii } from '@/theme/radii';
import { sizes } from '@/theme/sizes';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

// Four fill a first screen.
const PLACEHOLDERS = [0, 1, 2, 3];

// The shape of what is coming: a grid of wish cards, or rows. Only for the first load.
export function Loading({ shape = 'cards' }: { shape?: 'cards' | 'rows' }) {
  const { colors } = useAppTheme();
  const { t } = useTranslation();
  const block = { backgroundColor: colors.skeleton };

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t('states.loading')}
      accessibilityState={{ busy: true }}
      style={shape === 'cards' ? styles.grid : styles.rows}
    >
      {PLACEHOLDERS.map((key) =>
        shape === 'cards' ? (
          <View key={key} style={styles.cell}>
            <Card>
              <View style={[styles.photo, block]} />
              <View style={styles.lines}>
                <View style={[styles.line, styles.long, block]} />
                <View style={[styles.line, styles.short, block]} />
              </View>
            </Card>
          </View>
        ) : (
          <View key={key} style={styles.row}>
            <View style={[styles.circle, block]} />
            <View style={styles.rowLines}>
              <View style={[styles.line, styles.long, block]} />
              <View style={[styles.line, styles.short, block]} />
            </View>
          </View>
        ),
      )}
    </View>
  );
}

type EmptyProps = {
  // Drawn in the disc, usually an Icon in size "xlarge". Never a person.
  illustration?: ReactNode;
  title?: string;
  text: string;
  action?: { label: string; onPress: () => void; icon?: LucideIcon };
};

// Teaches the next step.
export function Empty({ illustration, title, text, action }: EmptyProps) {
  const { colors } = useAppTheme();

  return (
    <View style={styles.centered}>
      {illustration ? (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[styles.disc, { backgroundColor: colors.peach }]}
        >
          {illustration}
        </View>
      ) : null}
      {title ? (
        <Text accessibilityRole="header" style={[styles.title, { color: colors.ink }]}>
          {title}
        </Text>
      ) : null}
      <Text style={[styles.text, { color: colors.inkMuted }]}>{text}</Text>
      {action && <Button label={action.label} icon={action.icon} onPress={action.onPress} />}
    </View>
  );
}

// For a whole screen that could not load. `text` says what went wrong.
export function ErrorState({ text, onRetry }: { text: string; onRetry: () => void }) {
  const { colors } = useAppTheme();
  const { t } = useTranslation();

  return (
    <View style={styles.centered}>
      <View style={[styles.disc, { backgroundColor: colors.dangerBg }]}>
        <Icon icon={CircleAlert} color="dangerText" size="xlarge" />
      </View>
      <Text
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        style={[styles.text, { color: colors.ink }]}
      >
        {text}
      </Text>
      <Button label={t('actions.retry')} variant="secondary" onPress={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  // Two columns with space3 between them.
  cell: { width: '48%', marginBottom: spacing.space3 },
  photo: { aspectRatio: 1 },
  lines: { padding: spacing.space3, gap: spacing.space2 },
  line: { height: sizes.skeletonLine, borderRadius: radii.radiusSm },
  long: { width: '85%' },
  short: { width: '45%' },
  rows: { gap: spacing.space3 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.space3 },
  rowLines: { flex: 1, gap: spacing.space2 },
  circle: { width: sizes.avatar, height: sizes.avatar, borderRadius: radii.radiusFull },
  centered: {
    alignItems: 'center',
    gap: spacing.space2,
    paddingVertical: spacing.space8,
    paddingHorizontal: spacing.space6,
  },
  disc: {
    width: sizes.emptyDisc,
    height: sizes.emptyDisc,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.radiusFull,
    marginBottom: spacing.space3,
  },
  title: { ...typography.title, textAlign: 'center' },
  text: { ...typography.body, textAlign: 'center', maxWidth: sizes.emptyTextWidth },
});

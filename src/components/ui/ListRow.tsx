import Check from 'lucide-react-native/icons/check';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { radii } from '@/theme/radii';
import { borderWidths, sizes } from '@/theme/sizes';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

import { Icon } from './Icon';

export type ListRowProps = {
  title: string;
  subtitle?: string;
  // What a screen reader says, when title and subtitle do not tell which row this is.
  accessibilityLabel?: string;
  // Usually an Avatar or an Icon.
  leading?: ReactNode;
  // Stays its own control, so it can be a button (a menu) beside a pressable row.
  trailing?: ReactNode;
  // Shown and announced as such, and takes no press.
  disabled?: boolean;
} & (
  | { checked?: undefined; onPress?: () => void }
  // A checkbox, which `onPress` toggles.
  | { checked: boolean; onPress: () => void }
);

export function ListRow(props: ListRowProps) {
  const { title, subtitle, leading, trailing, onPress, checked, disabled = false } = props;
  const { colors } = useAppTheme();
  const isCheckbox = checked !== undefined;
  const content = (
    <>
      {leading}
      <View style={styles.text}>
        <Text style={[styles.title, { color: colors[disabled ? 'inkMuted' : 'ink'] }]}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.subtitle, { color: colors.inkMuted }]}>{subtitle}</Text>
        ) : null}
      </View>
      {isCheckbox && (
        <View
          style={[
            styles.box,
            checked
              ? {
                  backgroundColor: colors[disabled ? 'inkMuted' : 'accent'],
                  borderColor: colors[disabled ? 'inkMuted' : 'accent'],
                }
              : { borderColor: colors.lineStrong },
          ]}
        >
          {checked && <Icon icon={Check} color="onAccent" size="small" />}
        </View>
      )}
    </>
  );

  return (
    <View style={styles.row}>
      {onPress ? (
        <Pressable
          accessibilityRole={isCheckbox ? 'checkbox' : 'button'}
          accessibilityLabel={
            props.accessibilityLabel ?? (subtitle ? `${title}, ${subtitle}` : title)
          }
          accessibilityState={isCheckbox ? { checked } : undefined}
          disabled={disabled}
          onPress={onPress}
          style={({ pressed }) => [
            styles.main,
            pressed && { backgroundColor: colors.surfaceSunken },
          ]}
        >
          {content}
        </Pressable>
      ) : (
        <View style={styles.main}>{content}</View>
      )}
      {trailing}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.space2 },
  main: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space3,
    minHeight: spacing.space12,
    paddingVertical: spacing.space2,
    borderRadius: radii.radiusMd,
  },
  text: { flex: 1 },
  title: typography.bodyStrong,
  subtitle: typography.caption,
  box: {
    width: sizes.checkbox,
    height: sizes.checkbox,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.radiusSm,
    borderWidth: borderWidths.focus,
  },
});

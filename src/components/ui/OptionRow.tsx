import type { LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { radii } from '@/theme/radii';
import { borderWidths, sizes } from '@/theme/sizes';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

import { Icon } from './Icon';

export type OptionRowProps = {
  icon: LucideIcon;
  title: string;
  // What the choice does right now, with names where it can.
  description: string;
  selected: boolean;
  onPress: () => void;
  // Shown and announced as such, and takes no press.
  disabled?: boolean;
};

// One choice in a set where exactly one applies. The whole row is the touch target.
export function OptionRow(props: OptionRowProps) {
  const { icon, title, description, selected, onPress, disabled = false } = props;
  const { colors } = useAppTheme();

  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={`${title}, ${description}`}
      accessibilityState={{ checked: selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.row,
        selected && { backgroundColor: colors[disabled ? 'surfaceSunken' : 'peach'] },
      ]}
    >
      <View
        style={[styles.well, { backgroundColor: selected ? colors.surface : colors.surfaceSunken }]}
      >
        <Icon icon={icon} />
      </View>
      <View style={styles.text}>
        <Text style={[styles.title, { color: colors[disabled ? 'inkMuted' : 'ink'] }]}>
          {title}
        </Text>
        <Text style={[styles.description, { color: colors.inkMuted }]}>{description}</Text>
      </View>
      <View
        style={[styles.radio, { borderColor: selected ? colors.accentText : colors.lineStrong }]}
      >
        {selected && <View style={[styles.dot, { backgroundColor: colors.accentText }]} />}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space3,
    minHeight: sizes.optionRow,
    padding: spacing.space2,
    borderRadius: radii.radiusMd,
  },
  well: {
    width: sizes.avatar,
    height: sizes.avatar,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.radiusFull,
  },
  text: { flex: 1 },
  title: typography.bodyStrong,
  description: typography.caption,
  radio: {
    width: sizes.checkbox,
    height: sizes.checkbox,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.radiusFull,
    borderWidth: borderWidths.focus,
  },
  dot: { width: sizes.radioDot, height: sizes.radioDot, borderRadius: radii.radiusFull },
});

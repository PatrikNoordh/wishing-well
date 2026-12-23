import { StyleSheet, Text, View } from 'react-native';

import { Chip } from '@/components/ui/Chip';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

export type SettingChoiceProps<T extends string> = {
  title: string;
  options: readonly { value: T; label: string }[];
  selected: T;
  onSelect: (value: T) => void;
};

// One setting, with the choices where exactly one applies.
export function SettingChoice<T extends string>({
  title,
  options,
  selected,
  onSelect,
}: SettingChoiceProps<T>) {
  const { colors } = useAppTheme();

  return (
    <View style={styles.setting}>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.ink }]}>
        {title}
      </Text>
      <View style={styles.choices}>
        {options.map(({ value, label }) => (
          <Chip
            key={value}
            label={label}
            selected={value === selected}
            onPress={() => onSelect(value)}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  setting: { gap: spacing.space2 },
  title: typography.heading,
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.space2 },
});

import CircleAlert from 'lucide-react-native/icons/circle-alert';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import { radii } from '@/theme/radii';
import { borderWidths } from '@/theme/sizes';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

import { Icon } from './Icon';

export type TextFieldProps = Pick<
  TextInputProps,
  | 'placeholder'
  | 'keyboardType'
  | 'autoCapitalize'
  | 'autoComplete'
  | 'autoFocus'
  | 'multiline'
  | 'returnKeyType'
  | 'onSubmitEditing'
  | 'editable'
> & {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  hint?: string;
  // Takes the hint's place. Say what happened and what to do.
  error?: string;
  // Stops the typing there and shows the count.
  maxLength?: number;
  // false for a short field, where a count says nothing.
  showCount?: boolean;
};

export function TextField({
  label,
  value,
  hint,
  error,
  maxLength,
  showCount = true,
  multiline,
  ...inputProps
}: TextFieldProps) {
  const { colors } = useAppTheme();
  const { t } = useTranslation();
  const [focused, setFocused] = useState(false);
  const borderColor = error ? colors.dangerText : focused ? colors.focus : colors.lineStrong;
  const message = error ?? hint;

  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: colors.ink }]}>{label}</Text>
      <TextInput
        {...inputProps}
        accessibilityLabel={label}
        accessibilityHint={message}
        value={value}
        maxLength={maxLength}
        multiline={multiline}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholderTextColor={colors.inkMuted}
        selectionColor={colors.accent}
        style={[
          styles.input,
          multiline && styles.multiline,
          {
            color: colors.ink,
            backgroundColor: colors.surfaceSunken,
            borderColor,
            borderWidth: error || focused ? borderWidths.focus : borderWidths.control,
          },
        ]}
      />
      {/* The error gets its own ground: danger text is too faint on the screen's sage. */}
      <View
        style={[
          styles.footer,
          error ? [styles.errorFooter, { backgroundColor: colors.dangerBg }] : null,
        ]}
      >
        {error ? <Icon icon={CircleAlert} color="dangerText" size="small" /> : null}
        <Text
          accessibilityRole={error ? 'alert' : undefined}
          accessibilityLiveRegion="polite"
          style={[styles.message, { color: error ? colors.dangerText : colors.inkMuted }]}
        >
          {message}
        </Text>
        {maxLength !== undefined && showCount && (
          <Text
            accessibilityLabel={t('field.characters', { count: maxLength, length: value.length })}
            style={[
              styles.message,
              styles.count,
              { color: error ? colors.dangerText : colors.inkMuted },
            ]}
          >
            {t('field.count', { length: value.length, max: maxLength })}
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.space1 },
  label: typography.label,
  input: {
    // No line height: Android clips a single-line input's text with one.
    fontFamily: typography.body.fontFamily,
    fontSize: typography.body.fontSize,
    minHeight: spacing.space13,
    paddingHorizontal: spacing.space4,
    paddingVertical: spacing.space2,
    borderRadius: radii.radiusMd,
  },
  multiline: { textAlignVertical: 'top', paddingVertical: spacing.space3 },
  footer: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.space1 },
  errorFooter: {
    borderRadius: radii.radiusSm,
    paddingHorizontal: spacing.space2,
    paddingVertical: spacing.space1,
  },
  message: { ...typography.caption, flexShrink: 1 },
  count: { marginLeft: 'auto' },
});

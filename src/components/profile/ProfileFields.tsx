import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { Notice } from '@/components/ui/Notice';
import { TextField } from '@/components/ui/TextField';
import { useColumns } from '@/hooks/useColumns';
import { BIRTH_YEAR_MIN, DISPLAY_NAME_MAX_LENGTH } from '@/lib/constants';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

import type { useProfileForm } from './useProfileForm';

const PARTS = [
  { part: 'day', label: 'onboarding.day', length: 2 },
  { part: 'month', label: 'onboarding.month', length: 2 },
  { part: 'year', label: 'onboarding.year', length: 4 },
] as const;

type ProfileFieldsProps = {
  form: ReturnType<typeof useProfileForm>;
  // While the form is saved: what was typed then would be lost when it closes.
  disabled?: boolean;
  // Opens the keyboard on the name, for a form that starts empty.
  autoFocus?: boolean;
};

// Name and birthday, the same in onboarding and in "Edit profile".
export function ProfileFields({ form, disabled = false, autoFocus }: ProfileFieldsProps) {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  // Three narrow fields would cut a year off when the text is large.
  const stacked = useColumns() === 1;
  const { values, errors, set } = form;
  const editable = !disabled;

  return (
    <>
      <TextField
        editable={editable}
        label={t('onboarding.nameLabel')}
        value={values.name}
        onChangeText={(value) => set('name', value)}
        error={
          errors.name &&
          t(errors.name === 'email' ? 'onboarding.nameEmail' : 'onboarding.nameRequired')
        }
        maxLength={DISPLAY_NAME_MAX_LENGTH}
        autoComplete="name"
        autoCapitalize="words"
        autoFocus={autoFocus}
      />
      <Text accessibilityRole="header" style={[styles.heading, { color: colors.ink }]}>
        {t('onboarding.birthday')}
      </Text>
      <View testID="birthday" style={stacked ? styles.stacked : styles.date}>
        {PARTS.map(({ part, label, length }) => (
          <View key={part} style={!stacked && styles.part}>
            <TextField
              editable={editable}
              label={t(label)}
              value={values[part]}
              onChangeText={(value) => set(part, value)}
              maxLength={length}
              showCount={false}
              keyboardType="number-pad"
            />
          </View>
        ))}
      </View>
      {errors.birthday && (
        <Notice
          kind="error"
          text={
            errors.birthday === 'year'
              ? t('onboarding.yearInvalid', { min: BIRTH_YEAR_MIN })
              : t('onboarding.birthdayInvalid')
          }
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  heading: typography.label,
  // Aligned at the bottom, so the fields stay level when one label takes two lines.
  date: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.space2 },
  part: { flexGrow: 1, flexBasis: spacing.space16 },
  stacked: { flexDirection: 'column', gap: spacing.space2 },
});

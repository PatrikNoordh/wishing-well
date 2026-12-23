import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { TextField } from '@/components/ui/TextField';
import { useAuth } from '@/contexts/AuthContext';
import { useColumns } from '@/hooks/useColumns';
import { useUpdateProfile } from '@/hooks/useProfile';
import { errorKey } from '@/lib/api/errors';
import { hasAfterSignIn, keepAfterSignIn } from '@/lib/afterSignIn';
import { parseBirthday } from '@/lib/birthday';
import { BIRTH_YEAR_MIN, DISPLAY_NAME_MAX_LENGTH } from '@/lib/constants';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

const PARTS = [
  { part: 'day', label: 'onboarding.day', length: 2 },
  { part: 'month', label: 'onboarding.month', length: 2 },
  { part: 'year', label: 'onboarding.year', length: 4 },
] as const;

// The first sign-in: a name, and a birthday for those who want to give one.
export function OnboardingScreen() {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const { signOut, finishOnboarding } = useAuth();
  const update = useUpdateProfile();
  // Three narrow fields would cut a year off when the text is large.
  const stacked = useColumns() === 1;
  const [name, setName] = useState('');
  const [date, setDate] = useState({ day: '', month: '', year: '' });
  // Errors wait for a press of "Continue", and then follow the typing.
  const [tried, setTried] = useState(false);
  const birthday = parseBirthday(date.day, date.month, date.year);
  // The day and month are fine without it, so the year is what is wrong.
  const yearIsWrong = typeof parseBirthday(date.day, date.month, '') === 'string';

  const save = () => {
    setTried(true);
    if (!name.trim() || birthday === undefined) return;
    update.mutate(
      { display_name: name.trim(), birthday },
      {
        onSuccess: () => {
          // Straight to the camera, unless a link is what brought the person here.
          if (!hasAfterSignIn()) keepAfterSignIn('/add');
          finishOnboarding();
        },
      },
    );
  };

  return (
    <Screen title={t('onboarding.title')}>
      <Card padded>
        <TextField
          label={t('onboarding.nameLabel')}
          value={name}
          onChangeText={setName}
          error={tried && !name.trim() ? t('onboarding.nameRequired') : undefined}
          maxLength={DISPLAY_NAME_MAX_LENGTH}
          autoComplete="name"
          autoCapitalize="words"
          autoFocus
        />
        <Text accessibilityRole="header" style={[styles.heading, { color: colors.ink }]}>
          {t('onboarding.birthday')}
        </Text>
        <View testID="birthday" style={stacked ? styles.stacked : styles.date}>
          {PARTS.map(({ part, label, length }) => (
            <View key={part} style={!stacked && styles.part}>
              <TextField
                label={t(label)}
                value={date[part]}
                onChangeText={(value) => setDate((now) => ({ ...now, [part]: value }))}
                maxLength={length}
                showCount={false}
                keyboardType="number-pad"
              />
            </View>
          ))}
        </View>
        {tried && birthday === undefined && (
          <Notice
            kind="error"
            text={
              yearIsWrong
                ? t('onboarding.yearInvalid', { min: BIRTH_YEAR_MIN })
                : t('onboarding.birthdayInvalid')
            }
          />
        )}
        <Text style={[styles.text, { color: colors.ink }]}>{t('onboarding.privacy')}</Text>
        {update.error && <Notice kind="error" text={t(errorKey(update.error))} />}
        <Button label={t('onboarding.continue')} loading={update.isPending} onPress={save} />
        <Button label={t('me.logOut')} variant="ghost" onPress={signOut} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: typography.label,
  // Aligned at the bottom, so the fields stay level when one label takes two lines.
  date: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.space2 },
  part: { flexGrow: 1, flexBasis: spacing.space16 },
  stacked: { flexDirection: 'column', gap: spacing.space2 },
  text: typography.body,
});

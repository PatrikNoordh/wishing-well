import { useTranslation } from 'react-i18next';
import { StyleSheet, Text } from 'react-native';

import { ProfileFields } from '@/components/profile/ProfileFields';
import { useProfileForm } from '@/components/profile/useProfileForm';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { useAuth } from '@/contexts/AuthContext';
import { useUpdateProfile } from '@/hooks/useProfile';
import { errorKey } from '@/lib/api/errors';
import { hasAfterSignIn, keepAfterSignIn } from '@/lib/afterSignIn';
import { EMPTY_PROFILE_FORM } from '@/lib/profileForm';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

// The first sign-in: a name, and a birthday for those who want to give one.
export function OnboardingScreen() {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const { signOut, finishOnboarding } = useAuth();
  const update = useUpdateProfile();
  const form = useProfileForm(EMPTY_PROFILE_FORM);

  const save = () => {
    const fields = form.read();
    if (!fields) return;
    update.mutate(fields, {
      onSuccess: () => {
        // Straight to the camera, unless a link is what brought the person here.
        if (!hasAfterSignIn()) keepAfterSignIn('/add');
        finishOnboarding();
      },
    });
  };

  return (
    <Screen title={t('onboarding.title')}>
      <Card padded>
        <ProfileFields form={form} autoFocus />
        <Text style={[styles.text, { color: colors.ink }]}>{t('onboarding.privacy')}</Text>
        {update.error && <Notice kind="error" text={t(errorKey(update.error))} />}
        <Button label={t('onboarding.continue')} loading={update.isPending} onPress={save} />
        <Button label={t('me.logOut')} variant="ghost" onPress={signOut} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  text: typography.body,
});

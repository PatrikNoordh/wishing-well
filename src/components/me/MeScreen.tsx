import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { useAuth } from '@/contexts/AuthContext';
import { useReadOnReturn } from '@/hooks/useReadOnReturn';
import { saveSetting, useSettings, type Settings } from '@/lib/settings';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

import { ProfileCard } from './ProfileCard';
import { SettingChoice } from './SettingChoice';

const LANGUAGES = [
  { value: 'phone', label: 'me.followPhone' },
  { value: 'sv', label: 'me.swedish' },
  { value: 'en', label: 'me.english' },
] as const;

const THEMES = [
  { value: 'phone', label: 'me.followPhone' },
  { value: 'light', label: 'me.light' },
  { value: 'dark', label: 'me.dark' },
] as const;

// My profile and the app's settings.
export function MeScreen() {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const router = useRouter();
  useReadOnReturn();
  const { signOut } = useAuth();
  const settings = useSettings();
  const [notRemembered, setNotRemembered] = useState(false);
  const [asking, setAsking] = useState(false);
  const [deleteTried, setDeleteTried] = useState(false);
  const version = Constants.expoConfig?.version;

  const choose = <K extends keyof Settings>(key: K, value: Settings[K]) =>
    setNotRemembered(!saveSetting(key, value));

  return (
    <Screen title={t('tabs.me')}>
      <ProfileCard />
      <Card padded>
        <SettingChoice
          title={t('me.language')}
          options={LANGUAGES.map(({ value, label }) => ({ value, label: t(label) }))}
          selected={settings.language}
          onSelect={(value) => choose('language', value)}
        />
        <SettingChoice
          title={t('me.theme')}
          options={THEMES.map(({ value, label }) => ({ value, label: t(label) }))}
          selected={settings.theme}
          onSelect={(value) => choose('theme', value)}
        />
      </Card>
      {notRemembered && <Notice kind="error" text={t('me.notRemembered')} />}
      <Button
        label={t('blocked.title')}
        variant="secondary"
        onPress={() => router.push('/blocked')}
      />
      <Button label={t('me.logOut')} variant="secondary" onPress={signOut} />
      <Button label={t('me.delete')} variant="destructive" onPress={() => setAsking(true)} />
      {deleteTried && <Notice kind="error" text={t('me.deleteNotBuilt')} />}
      {__DEV__ && (
        <Button
          label={t('developer.title')}
          variant="secondary"
          onPress={() => router.push('/developer')}
        />
      )}
      {version ? (
        <Text style={[styles.version, { color: colors.ink }]}>{t('me.version', { version })}</Text>
      ) : null}
      {/* Really deleting the account is WISH-10. */}
      <Dialog
        visible={asking}
        title={t('me.deleteTitle')}
        text={t('me.deleteText')}
        confirmLabel={t('me.delete')}
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false);
          setDeleteTried(true);
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  version: { ...typography.caption, textAlign: 'center' },
});

import { useRouter } from 'expo-router';
import Camera from 'lucide-react-native/icons/camera';
import Lock from 'lucide-react-native/icons/lock';
import ShoppingBag from 'lucide-react-native/icons/shopping-bag';
import User from 'lucide-react-native/icons/user';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { Screen } from '@/components/ui/Screen';
import { useGoBack } from '@/hooks/useGoBack';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

const POINTS = [
  { icon: Camera, text: 'welcome.snap' },
  { icon: Lock, text: 'welcome.private' },
  { icon: User, text: 'welcome.profile' },
  { icon: ShoppingBag, text: 'welcome.reserve' },
] as const;

// What a new person is told between their name and the camera. Only onboarding leads here, so it
// comes once: it is not kept anywhere that it has been seen.
export function WelcomeScreen() {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const router = useRouter();
  const skip = useGoBack();

  // In this screen's place, so that going back from the camera does not return here.
  const snap = () => router.replace('/add');

  return (
    <Screen title={t('welcome.title')}>
      <Card padded>
        {POINTS.map(({ icon, text }) => (
          <View key={text} style={styles.point}>
            <Icon icon={icon} />
            <Text style={[styles.text, { color: colors.ink }]}>{t(text)}</Text>
          </View>
        ))}
        <Button label={t('wishes.snap')} icon={Camera} onPress={snap} />
        <Button label={t('welcome.skip')} variant="ghost" onPress={skip} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  point: { flexDirection: 'row', gap: spacing.space3 },
  text: { ...typography.body, flex: 1 },
});

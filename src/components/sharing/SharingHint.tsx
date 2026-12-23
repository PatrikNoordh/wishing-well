import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { saveSetting, useSettings } from '@/lib/settings';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

type SharingHintProps = {
  // Whether what it says is true is not known right now.
  unsaid: boolean;
  onShare: () => void;
};

// Said once, until it is answered: new wishes are private, and how that is changed. The caller
// shows it only while nothing is shared.
export function SharingHint({ unsaid, onShare }: SharingHintProps) {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const { sharingHint } = useSettings();

  if (sharingHint === 'seen') return null;
  const seen = () => saveSetting('sharingHint', 'seen');

  // While unsaid it is unseen and unheard, but not gone: it keeps its place.
  return (
    <View
      testID="sharing-hint"
      aria-hidden={unsaid}
      pointerEvents={unsaid ? 'none' : 'auto'}
      style={unsaid ? styles.unsaid : styles.said}
    >
      <Card>
        <Text style={[styles.text, { color: colors.ink }]}>{t('share.hint')}</Text>
        <View style={styles.buttons}>
          <Button
            label={t('share.shareMain', { name: t('wishes.main') })}
            variant="secondary"
            size="small"
            onPress={() => {
              seen();
              onShare();
            }}
          />
          <Button label={t('share.gotIt')} variant="ghost" size="small" onPress={seen} />
        </View>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  said: { opacity: 1 },
  unsaid: { opacity: 0 },
  text: typography.body,
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.space2 },
});

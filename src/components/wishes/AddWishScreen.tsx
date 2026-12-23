import { useRouter } from 'expo-router';
import { useEffect, useEffectEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { WishPhoto } from '@/components/ui/WishPhoto';
import { useSaveNewWish } from '@/hooks/useSaveNewWish';
import { errorKey } from '@/lib/api/errors';
import { keepRecoveredPhoto, peekRecoveredPhoto } from '@/lib/recoveredPhoto';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

import { NewWishForm } from './NewWishForm';
import { PhotoButtons } from './PhotoButtons';
import { usePhotoPicker } from './usePhotoPicker';

// Opens the camera at once. The photo is saved as a wish, and then gets its name.
export function AddWishScreen({ categoryId }: { categoryId?: string }) {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const router = useRouter();
  const { state, save, retry } = useSaveNewWish(categoryId);
  const picker = usePhotoPicker({ categoryId }, (photo) => void save(photo));

  const start = useEffectEvent(() => {
    const recovered = peekRecoveredPhoto();
    keepRecoveredPhoto(null);
    void (recovered ? save(recovered) : picker.takePhoto());
  });
  // After the effect, as picking clears the last problem before it opens anything.
  useEffect(() => queueMicrotask(() => start()), []);

  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const body = () => {
    switch (state.status) {
      case 'saved':
        return <NewWishForm wishId={state.wishId} photoUri={state.uri} onSaved={leave} />;
      case 'saving':
      case 'failed':
        return (
          <>
            <Card>
              <WishPhoto uri={state.uri} />
            </Card>
            {state.status === 'failed' ? (
              <Notice
                kind="error"
                text={t(errorKey(state.error))}
                action={{ label: t('actions.retry'), onPress: () => void retry() }}
              />
            ) : (
              <View
                accessible
                accessibilityRole="progressbar"
                accessibilityLabel={t('add.saving')}
                accessibilityState={{ busy: true }}
                style={styles.saving}
              >
                <ActivityIndicator color={colors.ink} />
                <Text style={[styles.text, { color: colors.ink }]}>{t('add.saving')}</Text>
              </View>
            )}
          </>
        );
      case 'idle':
        return <PhotoButtons picker={picker} />;
    }
  };

  return (
    <Screen title={t('tabs.add')} onBack={leave}>
      {body()}
    </Screen>
  );
}

const styles = StyleSheet.create({
  saving: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.space2,
  },
  text: { ...typography.body, flexShrink: 1 },
});

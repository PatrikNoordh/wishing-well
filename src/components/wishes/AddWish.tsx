import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import Camera from 'lucide-react-native/icons/camera';
import ImageIcon from 'lucide-react-native/icons/image';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Linking, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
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

const PICKER_OPTIONS: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 };

// Why there is no photo yet. Each has a text under `add.`.
type Problem = 'denied' | 'unavailable' | 'pickFailed';

// Opens the camera at once. The photo is saved as a wish, and then gets its name.
export function AddWish({ categoryId }: { categoryId?: string }) {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const router = useRouter();
  const { state, save, retry } = useSaveNewWish(categoryId);
  const [problem, setProblem] = useState<Problem | null>(null);
  const picking = useRef(false);
  const started = useRef(false);

  const pick = async (
    open: () => Promise<ImagePicker.ImagePickerResult | null>,
    failure: Problem,
  ) => {
    // A double tap opens one picker.
    if (picking.current) return;
    picking.current = true;
    setProblem(null);
    try {
      const result = await open();
      if (result && !result.canceled) void save(result.assets[0]);
    } catch {
      setProblem(failure);
    } finally {
      picking.current = false;
    }
  };

  const takePhoto = () =>
    pick(async () => {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        setProblem('denied');
        return null;
      }
      return ImagePicker.launchCameraAsync(PICKER_OPTIONS);
    }, 'unavailable');

  // The system's picker needs no permission, so none is asked for.
  const choosePhoto = () =>
    pick(() => ImagePicker.launchImageLibraryAsync(PICKER_OPTIONS), 'pickFailed');

  const start = useEffectEvent(() => {
    if (started.current) return;
    started.current = true;
    const recovered = peekRecoveredPhoto();
    keepRecoveredPhoto(null);
    void (recovered ? save(recovered) : takePhoto());
  });
  // After the effect, as picking clears the last problem before it opens anything.
  useEffect(() => queueMicrotask(() => start()), []);

  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const body = () => {
    switch (state.status) {
      case 'saved':
        return <NewWishForm wishId={state.wishId} onSaved={leave} />;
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
        return (
          <>
            {problem && <Notice kind="error" text={t(`add.${problem}`)} />}
            <Button label={t('add.takePhoto')} icon={Camera} onPress={() => void takePhoto()} />
            <Button
              label={t('add.choosePhoto')}
              icon={ImageIcon}
              variant="secondary"
              onPress={() => void choosePhoto()}
            />
            {problem === 'denied' && (
              <Button
                label={t('add.openSettings')}
                variant="secondary"
                onPress={() => void Linking.openSettings()}
              />
            )}
          </>
        );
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

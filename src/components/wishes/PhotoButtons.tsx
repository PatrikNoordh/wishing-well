import Camera from 'lucide-react-native/icons/camera';
import ImageIcon from 'lucide-react-native/icons/image';
import { useTranslation } from 'react-i18next';
import { Linking } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';

import type { usePhotoPicker } from './usePhotoPicker';

// "Take a photo" and "Choose a photo", with what stood in the way last time.
export function PhotoButtons({ picker }: { picker: ReturnType<typeof usePhotoPicker> }) {
  const { t } = useTranslation();
  const { problem, takePhoto, choosePhoto } = picker;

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

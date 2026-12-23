import ImageIcon from 'lucide-react-native/icons/image';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { usePhotoUploads } from '@/hooks/usePhotoUploads';
import { useUpload, useWatchUpload } from '@/hooks/useUpload';
import { errorKey } from '@/lib/api/errors';
import type { Wish } from '@/lib/api/types';

import { PhotoSheet } from './PhotoSheet';

type PhotoControlsProps = { wish: Wish; disabled?: boolean };

// Under my own wish's photo: what to do about a failed upload, and "Add photo" or "Change photo".
export function PhotoControls({ wish, disabled = false }: PhotoControlsProps) {
  const { t } = useTranslation();
  const upload = useUpload(wish.id);
  const { retry, drop } = usePhotoUploads();
  const [picking, setPicking] = useState(false);
  useWatchUpload(wish.id);
  const has = wish.image_path !== null || upload !== undefined;

  return (
    <>
      {upload?.status === 'failed' && (
        <>
          <Notice
            kind="error"
            text={t('photo.notSaved', { reason: t(errorKey(upload.error)) })}
            action={{ label: t('actions.retry'), onPress: () => retry(wish.id) }}
          />
          <Button
            label={t('photo.discard')}
            variant="secondary"
            onPress={() => void drop(wish.id)}
          />
        </>
      )}
      <Button
        label={has ? t('photo.change') : t('photo.add')}
        icon={ImageIcon}
        variant="secondary"
        disabled={disabled}
        onPress={() => setPicking(true)}
      />
      {picking && <PhotoSheet wish={wish} onClose={() => setPicking(false)} />}
    </>
  );
}

import { useTranslation } from 'react-i18next';

import { Sheet } from '@/components/ui/Sheet';
import { usePhotoUploads } from '@/hooks/usePhotoUploads';
import type { Wish } from '@/lib/api/types';

import { PhotoButtons } from './PhotoButtons';
import { usePhotoPicker } from './usePhotoPicker';

// A first or a new photo for a wish. It is saved as soon as it is picked.
export function PhotoSheet({ wish, onClose }: { wish: Wish; onClose: () => void }) {
  const { t } = useTranslation();
  const { start } = usePhotoUploads();
  const picker = usePhotoPicker({ wishId: wish.id }, (photo) => {
    start(wish.id, photo);
    onClose();
  });

  return (
    <Sheet visible title={t('photo.sheetTitle', { title: wish.title })} onClose={onClose}>
      <PhotoButtons picker={picker} />
    </Sheet>
  );
}

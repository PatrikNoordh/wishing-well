import { useRouter } from 'expo-router';
import Eye from 'lucide-react-native/icons/eye';
import Folder from 'lucide-react-native/icons/folder';
import Pencil from 'lucide-react-native/icons/pencil';
import Trash from 'lucide-react-native/icons/trash-2';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ChooseCategoriesSheet } from '@/components/categories/ChooseCategoriesSheet';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Notice } from '@/components/ui/Notice';
import { usePhotoUploads } from '@/hooks/usePhotoUploads';
import { useDeleteWish, type useWish } from '@/hooks/useWishes';
import { useNotice } from '@/contexts/NoticeContext';
import { useIsInFront } from '@/hooks/useIsInFront';
import { errorKey } from '@/lib/api/errors';
import type { Wish } from '@/lib/api/types';

type WishActionsProps = {
  wish: Wish;
  read: ReturnType<typeof useWish>;
  onDeleted: () => void;
  onShare: () => void;
};

// "Edit", "Categories", "Who can see this?" and "Delete wish". The question before deleting is
// the same for every wish: the owner must not be able to tell a reserved one from any other.
export function WishActions({ wish, read, onDeleted, onShare }: WishActionsProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const remove = useDeleteWish();
  const photos = usePhotoUploads();
  const tell = useNotice();
  const isInFront = useIsInFront();
  const [asking, setAsking] = useState(false);
  const [filing, setFiling] = useState(false);

  return (
    <>
      {remove.error && <Notice kind="error" text={t(errorKey(remove.error))} />}
      <Button
        label={t('wish.edit')}
        icon={Pencil}
        variant="secondary"
        disabled={remove.isPending}
        onPress={() => router.navigate({ pathname: '/edit/[id]', params: { id: wish.id } })}
      />
      <Button
        label={t('category.pick')}
        icon={Folder}
        variant="secondary"
        disabled={remove.isPending}
        onPress={() => setFiling(true)}
      />
      {filing && <ChooseCategoriesSheet wish={wish} read={read} onClose={() => setFiling(false)} />}
      <Button
        label={t('wishShare.title')}
        icon={Eye}
        variant="secondary"
        disabled={remove.isPending}
        onPress={onShare}
      />
      <Button
        label={remove.isPending ? t('wish.deleting') : t('wish.delete')}
        icon={Trash}
        variant="destructive"
        loading={remove.isPending}
        onPress={() => setAsking(true)}
      />
      <Dialog
        visible={asking}
        title={t('wish.deleteTitle', { title: wish.title })}
        text={t('wish.deleteText')}
        confirmLabel={t('wish.deleteConfirm')}
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false);
          // Not mutate(): its callbacks are dropped with the screen.
          remove.mutateAsync(wish).then(
            () => {
              // A photo still on its way has nowhere to go.
              void photos.drop(wish.id);
              onDeleted();
            },
            () => {
              // The row may be gone though the answer was lost.
              void photos.dropIfGone(wish.id);
              if (!isInFront()) tell(t('wish.notDeleted', { title: wish.title }));
            },
          );
        }}
      />
    </>
  );
}

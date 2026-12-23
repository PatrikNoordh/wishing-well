import { useRouter } from 'expo-router';
import Pencil from 'lucide-react-native/icons/pencil';
import Trash from 'lucide-react-native/icons/trash-2';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Notice } from '@/components/ui/Notice';
import { useDeleteWish } from '@/hooks/useWishes';
import { useNotice } from '@/contexts/NoticeContext';
import { useIsHere } from '@/hooks/useIsHere';
import { errorKey } from '@/lib/api/errors';
import type { Wish } from '@/lib/api/types';

// "Edit" and "Delete wish". The question before deleting is the same for every wish: the owner
// must not be able to tell a reserved one from any other.
export function WishActions({ wish, onDeleted }: { wish: Wish; onDeleted: () => void }) {
  const { t } = useTranslation();
  const router = useRouter();
  const remove = useDeleteWish();
  const tell = useNotice();
  const isHere = useIsHere();
  const [asking, setAsking] = useState(false);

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
              if (isHere()) onDeleted();
            },
            () => {
              if (!isHere()) tell(t('wish.notDeleted', { title: wish.title }));
            },
          );
        }}
      />
    </>
  );
}

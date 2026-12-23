import { useIsMutating } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { Dialog } from '@/components/ui/Dialog';
import { useAuth } from '@/contexts/AuthContext';
import { useLists } from '@/hooks/useLists';
import type { List } from '@/lib/api/types';
import { queryKeys } from '@/lib/queryKeys';

type DeleteCategoryDialogProps = {
  category: List;
  onConfirm: () => void;
  onCancel: () => void;
};

// The question before a category is deleted. Whether a link dies with it is read afresh.
export function DeleteCategoryDialog({ category, onConfirm, onCancel }: DeleteCategoryDialogProps) {
  const { t } = useTranslation();
  const { userId } = useAuth();
  const focused = useIsFocused();
  const lists = useLists(userId);
  const writing = useIsMutating({ mutationKey: queryKeys.lists(userId, userId) }) > 0;
  const current = lists.data?.find((list) => list.id === category.id) ?? category;
  const known = !writing && lists.isSuccess && lists.fetchStatus === 'idle';
  const text = !known
    ? 'category.deleteUnsureText'
    : current.share === 'link'
      ? 'category.deleteLinkText'
      : 'category.deleteText';

  return (
    <Dialog
      visible={focused}
      title={t('category.deleteTitle', { name: current.title })}
      text={t(text)}
      confirmLabel={t('category.deleteConfirm')}
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  );
}

import { useIsFocused } from 'expo-router';
import Pencil from 'lucide-react-native/icons/pencil';
import Share from 'lucide-react-native/icons/share-2';
import Trash from 'lucide-react-native/icons/trash-2';
import { useTranslation } from 'react-i18next';

import { Icon } from '@/components/ui/Icon';
import { ListRow } from '@/components/ui/ListRow';
import { Sheet } from '@/components/ui/Sheet';
import { useNotice } from '@/contexts/NoticeContext';
import { useDeleteList } from '@/hooks/useLists';
import type { List } from '@/lib/api/types';

import { CategoryNameSheet } from './CategoryNameSheet';
import { ChooseWishesSheet } from './ChooseWishesSheet';
import { DeleteCategoryDialog } from './DeleteCategoryDialog';

// What is open over my wishes. A category is held as it was when its menu was opened.
export type OpenCategorySheet =
  { kind: 'new' } | { kind: 'menu' | 'rename' | 'delete' | 'choose'; category: List };

type CategorySheetsProps = {
  open?: OpenCategorySheet;
  onOpen: (open?: OpenCategorySheet) => void;
  onCreated: (category: List) => void;
  onShare: (category: List) => void;
};

export function CategorySheets({ open, onOpen, onCreated, onShare }: CategorySheetsProps) {
  const { t } = useTranslation();
  const tell = useNotice();
  const focused = useIsFocused();
  const remove = useDeleteList();
  const close = () => onOpen(undefined);

  if (!open) return null;
  if (open.kind === 'new') return <CategoryNameSheet onClose={close} onCreated={onCreated} />;

  const { category } = open;
  const name = category.title ?? '';

  switch (open.kind) {
    case 'rename':
      return <CategoryNameSheet category={category} onClose={close} />;
    case 'choose':
      return <ChooseWishesSheet category={category} onClose={close} />;
    case 'menu':
      return (
        <Sheet visible={focused} title={name} onClose={close}>
          <ListRow
            title={t('sharing.share')}
            leading={<Icon icon={Share} />}
            onPress={() => {
              close();
              onShare(category);
            }}
          />
          <ListRow
            title={t('category.rename')}
            leading={<Icon icon={Pencil} />}
            onPress={() => onOpen({ kind: 'rename', category })}
          />
          <ListRow
            title={t('category.delete')}
            leading={<Icon icon={Trash} />}
            onPress={() => onOpen({ kind: 'delete', category })}
          />
        </Sheet>
      );
    case 'delete':
      return (
        <DeleteCategoryDialog
          category={category}
          onCancel={close}
          onConfirm={() => {
            close();
            remove.mutateAsync(category.id).catch(() => tell(t('category.notDeleted', { name })));
          }}
        />
      );
  }
}

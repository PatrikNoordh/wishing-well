import Plus from 'lucide-react-native/icons/plus';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet } from 'react-native';

import { Chip } from '@/components/ui/Chip';
import type { List } from '@/lib/api/types';
import { spacing } from '@/theme/spacing';

type CategoryChipsProps = {
  // "All" first: the name of the chip for every wish on the screen.
  allLabel: string;
  categories: List[];
  // Without one, "All" is selected.
  selectedId?: string;
  onSelect: (categoryId?: string) => void;
  // My own categories only: a long press on one opens its menu, and a last chip makes one.
  onMenu?: (category: List) => void;
  onNew?: () => void;
};

export function CategoryChips({
  allLabel,
  categories,
  selectedId,
  onSelect,
  onMenu,
  onNew,
}: CategoryChipsProps) {
  const { t } = useTranslation();

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.row}
      contentContainerStyle={styles.chips}
    >
      <Chip label={allLabel} selected={!selectedId} onPress={() => onSelect()} />
      {categories.map((category) => (
        <Chip
          key={category.id}
          // Only "All" has no title, and it is not among them.
          label={category.title ?? allLabel}
          selected={category.id === selectedId}
          onPress={() => onSelect(category.id)}
          onLongPress={onMenu && (() => onMenu(category))}
        />
      ))}
      {onNew && <Chip label={t('category.new')} icon={Plus} quiet onPress={onNew} />}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // The row scrolls to the screen's edges, past the padding around it.
  row: { marginHorizontal: -spacing.space4 },
  chips: { gap: spacing.space2, paddingHorizontal: spacing.space4 },
});

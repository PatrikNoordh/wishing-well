import { ScrollView, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Chip } from '@/components/ui/Chip';
import type { List } from '@/lib/api/types';
import { spacing } from '@/theme/spacing';

type CategoryChipsProps = {
  // "All" first, as useLists gives them.
  lists: List[];
  selectedId: string;
  // Without an id: "All".
  onSelect: (categoryId?: string) => void;
};

export function CategoryChips({ lists, selectedId, onSelect }: CategoryChipsProps) {
  const { t } = useTranslation();

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.row}
      contentContainerStyle={styles.chips}
    >
      {lists.map((list) => (
        <Chip
          key={list.id}
          label={list.title ?? t('wishes.main')}
          selected={list.id === selectedId}
          onPress={() => onSelect(list.is_main ? undefined : list.id)}
        />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // The row scrolls to the screen's edges, past the padding around it.
  row: { marginHorizontal: -spacing.space4 },
  chips: { gap: spacing.space2, paddingHorizontal: spacing.space4 },
});

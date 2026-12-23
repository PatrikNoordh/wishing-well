import type { ReactElement } from 'react';
import { FlatList, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { Wish } from '@/lib/api/types';
import { TWO_COLUMN_MIN_WIDTH } from '@/lib/constants';
import { spacing } from '@/theme/spacing';

export type WishGridProps = {
  wishes: readonly Wish[];
  renderWish: (wish: Wish) => ReactElement;
  header: ReactElement;
  // In place of the grid when there are no wishes.
  empty: ReactElement;
};

// Two columns, or one when the screen is narrow for the system font size. It scrolls itself.
export function WishGrid({ wishes, renderWish, header, empty }: WishGridProps) {
  const { width, fontScale } = useWindowDimensions();
  const columns = width / fontScale >= TWO_COLUMN_MIN_WIDTH ? 2 : 1;

  return (
    <FlatList
      // FlatList cannot change its number of columns in place.
      key={columns}
      numColumns={columns}
      data={wishes}
      keyExtractor={(wish) => wish.id}
      renderItem={({ item }) => (
        <View testID="wish-cell" style={columns === 2 ? styles.half : styles.full}>
          {renderWish(item)}
        </View>
      )}
      ListHeaderComponent={header}
      ListEmptyComponent={empty}
      columnWrapperStyle={columns === 2 ? styles.columns : undefined}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    />
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.space4, paddingBottom: spacing.space8, gap: spacing.space3 },
  columns: { gap: spacing.space3 },
  // Half the row each, also when the last one is alone.
  half: { width: '48%', flexGrow: 0 },
  full: { width: '100%' },
});

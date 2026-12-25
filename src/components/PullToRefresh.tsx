import { useState } from 'react';
import { RefreshControl, type RefreshControlProps } from 'react-native';

import { useReadAll } from '@/hooks/useReadAll';
import { useAppTheme } from '@/theme/useAppTheme';

// Pull down to read the screen again. Android wraps the scrolling view in it, so what that view
// hands over is passed on.
export function PullToRefresh(props: Partial<RefreshControlProps>) {
  const { colors } = useAppTheme();
  const readAll = useReadAll();
  // Only for a pull: a read made on its own shows nothing.
  const [refreshing, setRefreshing] = useState(false);

  const refresh = async () => {
    setRefreshing(true);
    await readAll({ cancelRefetch: true });
    setRefreshing(false);
  };

  return (
    <RefreshControl
      {...props}
      testID="pull-to-refresh"
      refreshing={refreshing}
      onRefresh={() => void refresh()}
      tintColor={colors.accentText}
      colors={[colors.accentText]}
      progressBackgroundColor={colors.surface}
    />
  );
}

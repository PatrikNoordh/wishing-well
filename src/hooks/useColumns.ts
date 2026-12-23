import { useWindowDimensions } from 'react-native';

import { TWO_COLUMN_MIN_WIDTH } from '@/lib/constants';

/** How many things fit side by side: one when the screen is narrow for the system font size. */
export function useColumns(): 1 | 2 {
  const { width, fontScale } = useWindowDimensions();
  return width / fontScale >= TWO_COLUMN_MIN_WIDTH ? 2 : 1;
}

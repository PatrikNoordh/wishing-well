import { useEffect } from 'react';

import { applyTheme, useSettings } from '@/lib/settings';

// The theme chosen under Me, for the whole app and the system's own dialogs.
export function useSyncTheme(): void {
  const { theme } = useSettings();

  useEffect(() => applyTheme(theme), [theme]);
}

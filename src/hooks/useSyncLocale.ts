import { useLocales } from 'expo-localization';
import { useEffect } from 'react';

import { i18n } from '@/lib/i18n';
import { resolveLocale } from '@/lib/i18n/locale';
import { useSettings } from '@/lib/settings';

// The language chosen under Me, or else the phone's, also when that changes while the app is
// open.
export function useSyncLocale(): void {
  const phone = resolveLocale(useLocales().map(({ languageCode }) => languageCode));
  const { language } = useSettings();
  const locale = language === 'phone' ? phone : language;

  useEffect(() => {
    if (i18n.language !== locale) void i18n.changeLanguage(locale);
  }, [locale]);
}

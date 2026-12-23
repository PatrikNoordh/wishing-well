import { useTranslation } from 'react-i18next';

import type { Wish } from '@/lib/api/types';
import { DEFAULT_CURRENCY } from '@/lib/constants';
import { formatPrice } from '@/lib/format';
import { resolveLocale } from '@/lib/i18n/locale';

/** A wish's price as text in the app's language, or undefined when it has none. */
export function useFormatPrice() {
  const { i18n } = useTranslation();
  const locale = resolveLocale([i18n.language]);

  return ({ price, currency }: Pick<Wish, 'price' | 'currency'>) =>
    price === null ? undefined : formatPrice(price, currency ?? DEFAULT_CURRENCY, locale);
}

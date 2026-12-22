import { useTranslation } from 'react-i18next';

import { ComingSoon } from '@/components/ComingSoon';

// Replaced by WISH-31.
export default function ReservedRoute() {
  const { t } = useTranslation();

  return <ComingSoon title={t('tabs.reserved')} />;
}

import type { PropsWithChildren } from 'react';
import { useTranslation } from 'react-i18next';

import { Empty } from '@/components/States';
import { Screen } from '@/components/ui/Screen';

// A tab whose screen a later ticket builds.
export function ComingSoon({ title, children }: PropsWithChildren<{ title: string }>) {
  const { t } = useTranslation();

  return (
    <Screen title={title}>
      <Empty text={t('comingSoon')} />
      {children}
    </Screen>
  );
}

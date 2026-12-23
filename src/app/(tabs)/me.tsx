import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { ComingSoon } from '@/components/ComingSoon';
import { Button } from '@/components/ui/Button';

// Replaced by WISH-32, which keeps a way to the developer screen in development builds.
export default function MeRoute() {
  const { t } = useTranslation();
  const router = useRouter();

  return (
    <ComingSoon title={t('tabs.me')}>
      {__DEV__ && (
        <Button
          label={t('developer.title')}
          variant="secondary"
          onPress={() => router.push('/developer')}
        />
      )}
    </ComingSoon>
  );
}

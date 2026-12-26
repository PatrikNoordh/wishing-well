import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { Empty } from '@/components/States';
import { Screen } from '@/components/ui/Screen';
import { useSession } from '@/contexts/AuthContext';

// An address no screen has, such as a link that lost its code on the way.
export function NotFoundScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { session } = useSession();
  // Signed out or not set up, there is no start screen to go back to, only the way in.
  const start = !session ? '/sign-in' : session.needsName ? '/onboarding' : '/';
  const goBack = () => (router.canGoBack() ? router.back() : router.replace(start));

  return (
    <Screen onBack={goBack}>
      <Empty text={t('notFound.text')} />
    </Screen>
  );
}

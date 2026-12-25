import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { ErrorState, Loading } from '@/components/States';
import { useAuth } from '@/contexts/AuthContext';
import { useProfile } from '@/hooks/useProfile';
import { errorKey } from '@/lib/api/errors';
import type { Profile } from '@/lib/api/types';

type OwnProfileProps = {
  children: (profile: Profile, read: ReturnType<typeof useProfile>) => ReactNode;
};

// The signed-in person's own profile, once it has been read.
export function OwnProfile({ children }: OwnProfileProps) {
  const { t } = useTranslation();
  const { userId } = useAuth();
  const profile = useProfile(userId);
  const retry = () => void profile.refetch();

  if (!profile.data) {
    // My own profile is always there, so no answer is a failed read.
    return profile.isFetching ? (
      <Loading shape="rows" />
    ) : (
      <ErrorState text={t(errorKey(profile.error))} onRetry={retry} />
    );
  }

  return children(profile.data, profile);
}

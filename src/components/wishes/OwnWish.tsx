import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { Empty, ErrorState, Loading } from '@/components/States';
import { useAuth } from '@/contexts/AuthContext';
import { useWish } from '@/hooks/useWishes';
import { errorKey } from '@/lib/api/errors';
import type { Wish } from '@/lib/api/types';

type OwnWishProps = {
  wishId?: string;
  children: (wish: Wish, read: ReturnType<typeof useWish>) => ReactNode;
};

// One of the signed-in person's own wishes. Someone else's is as gone as a removed one.
export function OwnWish({ wishId, children }: OwnWishProps) {
  const { t } = useTranslation();
  const { userId } = useAuth();
  // No wish has an empty id, so a broken address finds nothing.
  const wish = useWish(wishId ?? '');

  if (wish.data?.owner_id === userId) return children(wish.data, wish);
  if (wish.data !== undefined) {
    return <Empty title={t('wish.goneTitle')} text={t('wish.goneText')} />;
  }
  if (wish.error) {
    return <ErrorState text={t(errorKey(wish.error))} onRetry={() => void wish.refetch()} />;
  }
  return <Loading shape="rows" />;
}

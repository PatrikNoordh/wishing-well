import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { PullToRefresh } from '@/components/PullToRefresh';
import { Empty, ErrorState, Loading } from '@/components/States';
import { Card } from '@/components/ui/Card';
import { DismissTo } from '@/components/ui/DismissTo';
import { ReadNotice } from '@/components/ui/ReadNotice';
import { ReserveControl } from '@/components/ui/ReserveControl';
import { Screen } from '@/components/ui/Screen';
import { Toast, type ToastProps } from '@/components/ui/Toast';
import { WishPhoto } from '@/components/ui/WishPhoto';
import { ShopLink } from '@/components/wishes/ShopLink';
import { WishText } from '@/components/wishes/WishText';
import { useAuth } from '@/contexts/AuthContext';
import { useGoBack } from '@/hooks/useGoBack';
import { usePhotoUrl } from '@/hooks/usePhotos';
import { useReadOnReturn } from '@/hooks/useReadOnReturn';
import { useReserveActions, useReserveControls } from '@/hooks/useReserveControls';
import { useWish } from '@/hooks/useWishes';
import { errorKey } from '@/lib/api/errors';
import type { Wish } from '@/lib/api/types';

type DetailsProps = {
  wish: Wish;
  read: ReturnType<typeof useWish>;
  actions: ReturnType<typeof useReserveActions>;
};

// Its own component, so that nothing about reservations is asked for until the wish is known
// to be someone else's.
function Details({ wish, read, actions }: DetailsProps) {
  const photo = usePhotoUrl(wish.image_path);
  const { reservations, contacts, controlFor } = useReserveControls(wish.owner_id, actions);
  const reserve = controlFor(wish);
  const reads = [read, reservations, contacts];
  const error = reads.find((each) => each.error)?.error;
  const retry = () => void Promise.all(reads.map((each) => each.refetch()));

  return (
    <>
      <Card>
        <WishPhoto uri={photo.data} />
      </Card>
      <WishText wish={wish} />
      {error && <ReadNotice error={error} onRetry={retry} />}
      {wish.url && <ShopLink url={wish.url} />}
      {reserve && <ReserveControl {...reserve} wishTitle={wish.title} />}
    </>
  );
}

// Someone else's wish. It shows only what the reads give: nothing on who else sees it, its
// lists or what is hidden.
export function PersonWishScreen({ wishId }: { wishId: string }) {
  const { t } = useTranslation();
  const { userId } = useAuth();
  const goBack = useGoBack();
  const wish = useWish(wishId);
  const [toast, setToast] = useState<ToastProps['toast']>(null);
  // Up here: the wish may be gone, and its part with it, before a refusal is in.
  const actions = useReserveActions((message) => setToast({ message, tone: 'error' }));
  useReadOnReturn();

  // My own wish has its own screen, which never shows a reservation.
  if (wish.data?.owner_id === userId) {
    return <DismissTo href={{ pathname: '/wish/[id]', params: { id: wishId } }} />;
  }

  const body = () => {
    if (wish.data) {
      return <Details wish={wish.data} read={wish} actions={actions} />;
    }
    // An earlier "nothing" may be on its way out.
    if (wish.isFetching) return <Loading shape="rows" />;
    if (wish.error) {
      return <ErrorState text={t(errorKey(wish.error))} onRetry={() => void wish.refetch()} />;
    }
    // One answer for every reason.
    if (wish.data === null) return <Empty text={t('personWish.goneText')} />;
    return <Loading shape="rows" />;
  };

  return (
    <Screen
      onBack={goBack}
      overlay={<Toast toast={toast} onDismiss={() => setToast(null)} />}
      refreshControl={<PullToRefresh />}
    >
      {body()}
    </Screen>
  );
}

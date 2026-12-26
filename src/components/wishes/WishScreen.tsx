import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text } from 'react-native';

import { WishShareSheet } from '@/components/sharing/WishShareSheet';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { WishPhoto } from '@/components/ui/WishPhoto';
import { useGoBack } from '@/hooks/useGoBack';
import { useLeaveWhen } from '@/hooks/useLeaveWhen';
import { useMyAudiences } from '@/hooks/useMyAudiences';
import { useWishPhoto } from '@/hooks/useWishPhoto';
import type { useWish } from '@/hooks/useWishes';
import { errorKey } from '@/lib/api/errors';
import type { Wish } from '@/lib/api/types';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

import { OwnWish } from './OwnWish';
import { PhotoControls } from './PhotoControls';
import { ShopLink } from './ShopLink';
import { useAudienceText } from './useAudienceText';
import { WishActions } from './WishActions';
import { WishText } from './WishText';

type DetailsProps = { wish: Wish; read: ReturnType<typeof useWish>; onDeleted: () => void };

function Details({ wish, read, onDeleted }: DetailsProps) {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const audienceText = useAudienceText();
  const photo = useWishPhoto(wish);
  const audiences = useMyAudiences([wish], read);
  const [sharing, setSharing] = useState(false);

  const audience = audiences.wishOf(wish);
  const categories = (audiences.lists.data ?? [])
    .filter((list) =>
      audiences.items.data?.some((item) => item.wish_id === wish.id && item.list_id === list.id),
    )
    .map((list) => list.title);
  const { url } = wish;
  const error = read.error ?? audiences.error;
  const retry = () => void Promise.all([read.refetch(), audiences.refetch()]);

  return (
    <>
      <Card>
        <WishPhoto
          uri={photo.uri}
          status={photo.status}
          label={audienceText.label(audience)}
          onPressLabel={() => setSharing(true)}
        />
      </Card>
      <PhotoControls wish={wish} />
      <WishText wish={wish}>
        {categories.length > 0 && (
          <Text style={[styles.body, { color: colors.ink }]}>
            {t('wish.categories', { names: categories.join(', ') })}
          </Text>
        )}
      </WishText>
      {error && (
        <Notice
          kind="error"
          text={t(errorKey(error))}
          action={{ label: t('actions.retry'), onPress: retry }}
        />
      )}
      {url && <ShopLink url={url} />}
      <WishActions wish={wish} read={read} onDeleted={onDeleted} onShare={() => setSharing(true)} />
      {sharing && <WishShareSheet wishId={wish.id} onClose={() => setSharing(false)} />}
    </>
  );
}

export function WishScreen({ wishId }: { wishId?: string }) {
  const goBack = useGoBack();
  // Kept here, above the wish: its own parts are gone as soon as it is deleted.
  const [deletedId, setDeletedId] = useState<string>();
  useLeaveWhen(deletedId !== undefined && deletedId === wishId, goBack);

  return (
    <Screen onBack={goBack}>
      <OwnWish wishId={wishId}>
        {(wish, read) => (
          // A question or a sheet belongs to one wish: another gets its own.
          <Details key={wish.id} wish={wish} read={read} onDeleted={() => setDeletedId(wish.id)} />
        )}
      </OwnWish>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: typography.body,
});

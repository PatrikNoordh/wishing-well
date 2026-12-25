import { useRouter } from 'expo-router';

import { ReserveControl, type ReserveControlProps } from '@/components/ui/ReserveControl';
import { WishCard } from '@/components/ui/WishCard';
import { useFormatPrice } from '@/hooks/useFormatPrice';
import { usePhotoUrl } from '@/hooks/usePhotos';
import type { Wish } from '@/lib/api/types';

type PersonWishCardProps = {
  wish: Wish;
  // Without it, what is taken is not known, and nothing is offered.
  reserve?: Omit<ReserveControlProps, 'wishTitle'>;
};

// One of someone else's wishes in the grid.
export function PersonWishCard({ wish, reserve }: PersonWishCardProps) {
  const router = useRouter();
  const price = useFormatPrice();
  const photo = usePhotoUrl(wish.image_path);

  return (
    <WishCard
      title={wish.title}
      price={price(wish)}
      shop={wish.store_name ?? undefined}
      uri={photo.data}
      // navigate, not push: a second press does not open it twice.
      onPress={() => router.navigate({ pathname: '/person-wish/[id]', params: { id: wish.id } })}
      footer={reserve ? <ReserveControl {...reserve} wishTitle={wish.title} /> : null}
    />
  );
}

import { useRouter } from 'expo-router';

import { WishCard } from '@/components/ui/WishCard';
import { useFormatPrice } from '@/hooks/useFormatPrice';
import { usePhotoUrl } from '@/hooks/usePhotos';
import type { Wish } from '@/lib/api/types';
import type { Audience } from '@/lib/audience';

import { useAudienceText } from './useAudienceText';

// One of the signed-in person's own wishes in the grid.
export function WishGridItem({ wish, audience }: { wish: Wish; audience?: Audience }) {
  const router = useRouter();
  const price = useFormatPrice();
  const audienceText = useAudienceText();
  const photo = usePhotoUrl(wish.image_path);

  return (
    <WishCard
      title={wish.title}
      price={price(wish)}
      shop={wish.store_name ?? undefined}
      uri={photo.data}
      label={audience && audienceText.label(audience)}
      onPress={() => router.navigate({ pathname: '/wish/[id]', params: { id: wish.id } })}
    />
  );
}

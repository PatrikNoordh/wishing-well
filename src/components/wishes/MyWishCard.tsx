import { useRouter } from 'expo-router';

import { WishCard } from '@/components/ui/WishCard';
import { useFormatPrice } from '@/hooks/useFormatPrice';
import { useWishPhoto } from '@/hooks/useWishPhoto';
import type { Wish } from '@/lib/api/types';
import type { Audience } from '@/lib/audience';

import { useAudienceText } from './useAudienceText';

// One of the signed-in person's own wishes in the grid.
type MyWishCardProps = { wish: Wish; audience: Audience; onShare: () => void };

export function MyWishCard({ wish, audience, onShare }: MyWishCardProps) {
  const router = useRouter();
  const price = useFormatPrice();
  const audienceText = useAudienceText();
  const photo = useWishPhoto(wish);

  return (
    <WishCard
      title={wish.title}
      price={price(wish)}
      shop={wish.store_name ?? undefined}
      uri={photo.uri}
      status={photo.status}
      label={audienceText.label(audience)}
      labelButton={{
        accessibilityLabel: audienceText.openLabel(audience, wish.title),
        onPress: onShare,
      }}
      onPress={() => router.navigate({ pathname: '/wish/[id]', params: { id: wish.id } })}
    />
  );
}

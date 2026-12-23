import { useLocalSearchParams } from 'expo-router';

import { WishScreen } from '@/components/wishes/WishScreen';
import { wishParams } from '@/lib/routeParams';

export default function WishRoute() {
  const { id } = wishParams.parse(useLocalSearchParams());

  return <WishScreen wishId={id} />;
}

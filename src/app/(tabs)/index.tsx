import { useLocalSearchParams } from 'expo-router';

import { WishesScreen } from '@/components/wishes/WishesScreen';
import { categoryParams } from '@/lib/routeParams';

// "All", or with `?category=` one of its categories.
export default function WishesRoute() {
  const { category } = categoryParams.parse(useLocalSearchParams());

  return <WishesScreen categoryId={category} />;
}

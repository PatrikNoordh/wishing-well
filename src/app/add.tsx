import { useLocalSearchParams } from 'expo-router';

import { AddWishScreen } from '@/components/wishes/AddWishScreen';
import { categoryParams } from '@/lib/routeParams';

export default function AddRoute() {
  const { category } = categoryParams.parse(useLocalSearchParams());

  return <AddWishScreen categoryId={category} />;
}

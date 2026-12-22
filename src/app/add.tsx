import { useLocalSearchParams } from 'expo-router';

import { AddWish } from '@/components/wishes/AddWish';
import { categoryParams } from '@/lib/routeParams';

export default function AddRoute() {
  const { category } = categoryParams.parse(useLocalSearchParams());

  return <AddWish categoryId={category} />;
}

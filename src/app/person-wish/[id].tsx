import { useLocalSearchParams } from 'expo-router';

import { PersonWishScreen } from '@/components/people/PersonWishScreen';
import { wishParams } from '@/lib/routeParams';

export default function PersonWishRoute() {
  const { id } = wishParams.parse(useLocalSearchParams());

  // No wish has an empty id, so a broken address finds nothing.
  return <PersonWishScreen key={id} wishId={id ?? ''} />;
}

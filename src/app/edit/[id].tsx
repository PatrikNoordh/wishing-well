import { useLocalSearchParams } from 'expo-router';

import { EditWishScreen } from '@/components/wishes/EditWishScreen';
import { wishParams } from '@/lib/routeParams';

export default function EditWishRoute() {
  const { id } = wishParams.parse(useLocalSearchParams());

  return <EditWishScreen wishId={id} />;
}

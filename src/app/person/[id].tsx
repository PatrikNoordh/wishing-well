import { Redirect, useLocalSearchParams } from 'expo-router';

import { PersonScreen } from '@/components/people/PersonScreen';
import { useAuth } from '@/contexts/AuthContext';
import { personParams } from '@/lib/routeParams';

export default function PersonRoute() {
  const { id } = personParams.parse(useLocalSearchParams());
  const { userId } = useAuth();

  // My own page is "All", which never shows a reservation.
  if (id === userId) return <Redirect href="/" />;

  // No person has an empty id, so a broken address finds nothing.
  return <PersonScreen personId={id ?? ''} />;
}

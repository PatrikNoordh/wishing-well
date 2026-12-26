import { useLocalSearchParams } from 'expo-router';

import { PersonScreen } from '@/components/people/PersonScreen';
import { DismissTo } from '@/components/ui/DismissTo';
import { useAuth } from '@/contexts/AuthContext';
import { personParams } from '@/lib/routeParams';

export default function PersonRoute() {
  const { id, list } = personParams.parse(useLocalSearchParams());
  const { userId } = useAuth();

  // My own page is "All", which never shows a reservation.
  if (id === userId) return <DismissTo href="/" />;

  // No person has an empty id, so a broken address finds nothing.
  return <PersonScreen personId={id ?? ''} listId={list} />;
}

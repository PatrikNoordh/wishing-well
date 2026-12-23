import { useLocalSearchParams } from 'expo-router';

import { ListLinkScreen } from '@/components/people/ListLinkScreen';
import { codeParams } from '@/lib/routeParams';

// wishingwell://l/<code>
export default function ListLinkRoute() {
  const { code } = codeParams.parse(useLocalSearchParams());

  return <ListLinkScreen key={code} code={code} />;
}

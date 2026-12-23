import { useLocalSearchParams } from 'expo-router';

import { LinkScreen } from '@/components/people/LinkScreen';
import { codeParams } from '@/lib/routeParams';

// wishingwell://l/<code>
export default function ListLinkRoute() {
  const { code } = codeParams.parse(useLocalSearchParams());

  return <LinkScreen key={code} code={code} />;
}

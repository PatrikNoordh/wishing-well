import { useLocalSearchParams } from 'expo-router';

import { InviteScreen } from '@/components/people/InviteScreen';
import { codeParams } from '@/lib/routeParams';

// wishingwell://invite/<code>
export default function InviteRoute() {
  const { code } = codeParams.parse(useLocalSearchParams());

  return <InviteScreen key={code} code={code} />;
}

import { NotFoundScreen } from '@/components/notFound/NotFoundScreen';

// Without this, expo-router shows its own page, in English only.
export default function NotFoundRoute() {
  return <NotFoundScreen />;
}

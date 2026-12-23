import { useRouter } from 'expo-router';

/** Back, or to the start when a link opened the screen and there is nothing behind it. */
export function useGoBack() {
  const router = useRouter();
  return () => (router.canGoBack() ? router.back() : router.replace('/'));
}

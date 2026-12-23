import { getSession } from '@/lib/api/session';
import { keepArrival, parseLink } from '@/lib/arrival';

// Every address from outside the app comes through here, and nothing from inside it. A link
// opened before the person is signed in and set up waits until they are.
export function redirectSystemPath({ path }: { path: string }) {
  const link = parseLink(path);
  if (!link) return path;
  const session = getSession();
  if (session && !session.needsName) return path;
  keepArrival(link);
  return session ? '/onboarding' : '/sign-in';
}

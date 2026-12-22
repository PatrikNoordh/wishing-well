// Who is signed in. With Supabase this is the client's session.
import { assertMockAllowed, mock } from './mock/server';

export function getSessionUserId(): string | null {
  assertMockAllowed();
  return mock.userId;
}

/** Mock sign-in: the real one needs an emailed code (WISH-7). */
export function setSessionUserId(userId: string) {
  assertMockAllowed();
  mock.userId = userId;
}

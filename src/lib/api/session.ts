// Who is signed in. With Supabase this is the client's session.
import { assertMockAllowed, mock } from './mock/server';

export type Session = {
  userId: string;
  // A first sign-in: no name yet, so onboarding comes before anything else.
  needsName: boolean;
};

export function getSessionUserId(): string | null {
  assertMockAllowed();
  return mock.userId;
}

/** A profile starts with an empty name (handle_new_user), which onboarding fills in. */
export function getSession(): Session | null {
  const userId = getSessionUserId();
  if (userId === null) return null;
  const profile = mock.db.profiles.find((p) => p.id === userId);
  return { userId, needsName: profile?.display_name === '' };
}

/** Takes over the session of a person who has signed in, or ends it with null. */
export function setSessionUserId(userId: string | null) {
  assertMockAllowed();
  mock.userId = userId;
}

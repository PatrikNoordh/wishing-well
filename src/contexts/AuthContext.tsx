import { useQueryClient } from '@tanstack/react-query';
import { createContext, Fragment, useContext, useState, type PropsWithChildren } from 'react';

import { getSession, setSessionUserId, watchSession, type Session } from '@/lib/api/session';
import { takeAfterSignIn } from '@/lib/afterSignIn';
import { keepCameraTarget } from '@/lib/cameraTarget';
import { keepRecoveredPhoto } from '@/lib/recoveredPhoto';

type SessionState = {
  session: Session | null;
  // Whether the session the app started with is still on. A function, so that something slow
  // gets the answer of the moment it lands.
  isStartSession: () => boolean;
  signIn: (userId: string) => void;
  signOut: () => void;
  // The name has been saved, so onboarding is over.
  finishOnboarding: () => void;
};

const AuthContext = createContext<SessionState | null>(null);

export function AuthProvider({ children }: PropsWithChildren) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState(getSession);
  const [isStartSession] = useState(watchSession);

  // Nothing read or waiting for the last person is kept for the next one.
  const change = (userId: string | null) => {
    // What waits for the person who leaves. A link opened before a sign-in stays.
    if (session) {
      takeAfterSignIn();
      keepRecoveredPhoto(null);
      keepCameraTarget(null);
    }
    setSessionUserId(userId);
    queryClient.clear();
    setSession(getSession());
  };

  const value: SessionState = {
    session,
    isStartSession,
    signIn: (userId) => {
      if (userId !== session?.userId) change(userId);
    },
    signOut: () => change(null),
    finishOnboarding: () => setSession(getSession()),
  };

  return (
    <AuthContext value={value}>
      {/* A new person gets new screens, so nothing the last one saw or typed stays. */}
      <Fragment key={session?.userId ?? ''}>{children}</Fragment>
    </AuthContext>
  );
}

/** Who is signed in, if anyone. */
export function useSession(): SessionState {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useSession needs an AuthProvider');
  return value;
}

/** For the screens that only a signed-in person reaches. */
export function useAuth() {
  const { session, signIn, ...rest } = useSession();
  if (!session) throw new Error('useAuth needs someone signed in');
  // `switchUser` is like signing out and in as someone else. Only the developer screen uses it.
  return { ...rest, userId: session.userId, switchUser: signIn };
}

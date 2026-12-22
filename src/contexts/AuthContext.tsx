import { useQueryClient } from '@tanstack/react-query';
import { createContext, Fragment, useContext, useState, type PropsWithChildren } from 'react';

import { getSessionUserId, setSessionUserId } from '@/lib/api/session';

type Auth = {
  userId: string;
  // Like signing out and in as someone else. Only the developer screen uses it.
  switchUser: (userId: string) => void;
};

const AuthContext = createContext<Auth | null>(null);

// Only as much as is needed to know who is signed in. Sign-in comes with WISH-32.
export function AuthProvider({ children }: PropsWithChildren) {
  const queryClient = useQueryClient();
  const [userId, setUserId] = useState(() => {
    const id = getSessionUserId();
    if (id === null) throw new Error('No one is signed in');
    return id;
  });

  const switchUser = (next: string) => {
    if (next === userId) return;
    setSessionUserId(next);
    queryClient.clear();
    setUserId(next);
  };

  return (
    <AuthContext value={{ userId, switchUser }}>
      {/* A new person gets new screens, so nothing the last one saw or typed stays. */}
      <Fragment key={userId}>{children}</Fragment>
    </AuthContext>
  );
}

export function useAuth(): Auth {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('useAuth needs an AuthProvider');
  return auth;
}

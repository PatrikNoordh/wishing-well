import { QueryClientProvider } from '@tanstack/react-query';
import { useState, type PropsWithChildren } from 'react';

import { AuthProvider } from '@/contexts/AuthContext';
import { NoticeProvider } from '@/contexts/NoticeContext';
import { createQueryClient } from '@/lib/queryClient';

// What every screen needs to read data.
export function AppProviders({ children }: PropsWithChildren) {
  const [queryClient] = useState(createQueryClient);

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <NoticeProvider>{children}</NoticeProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

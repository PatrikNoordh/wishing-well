import { useQuery } from '@tanstack/react-query';

import { useAuth } from '@/contexts/AuthContext';
import { fetchMyWishAudiences } from '@/lib/api/wishAudience';
import { queryKeys } from '@/lib/queryKeys';

/** The chosen people of all my wishes. */
export function useMyWishAudiences() {
  const { userId } = useAuth();
  return useQuery({ queryKey: queryKeys.wishAudiences(userId), queryFn: fetchMyWishAudiences });
}

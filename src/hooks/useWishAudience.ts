import { useQuery } from '@tanstack/react-query';

import { useAuth } from '@/contexts/AuthContext';
import { fetchWishAudience } from '@/lib/api/wishAudience';
import { queryKeys } from '@/lib/queryKeys';

/** The chosen people of one of the caller's own wishes. */
export function useWishAudience(wishId: string) {
  const { userId } = useAuth();
  return useQuery({
    queryKey: queryKeys.wishAudience(userId, wishId),
    queryFn: () => fetchWishAudience(wishId),
  });
}

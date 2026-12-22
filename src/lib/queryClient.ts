import { QueryClient } from '@tanstack/react-query';

export function createQueryClient() {
  // No silent retries: an error shows at once, with "Try again".
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

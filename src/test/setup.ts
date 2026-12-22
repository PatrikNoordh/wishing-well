import type * as ReactQuery from '@tanstack/react-query';

// TanStack Query keeps unused data for five minutes with a timer, which would keep Jest alive.
jest.mock('@/lib/queryClient', () => {
  const { QueryClient } = jest.requireActual<typeof ReactQuery>('@tanstack/react-query');
  return {
    createQueryClient: () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: false, gcTime: Infinity },
          mutations: { gcTime: Infinity },
        },
      }),
  };
});

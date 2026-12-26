import type * as ReactQuery from '@tanstack/react-query';
import type * as ReactModule from 'react';

// The phone's key-value store, in memory: each test file starts with an empty one.
jest.mock('expo-sqlite/kv-store', () => {
  const values = new Map<string, string>();
  return {
    __esModule: true,
    default: {
      getItemSync: (key: string) => values.get(key) ?? null,
      setItemSync: (key: string, value: string) => void values.set(key, value),
      clearSync: () => values.clear(),
    },
  };
});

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

// React Native's Jest setup makes this a mock that remembers every call until the file ends:
// about 6 MB for each test that renders the app, too much for CI in the large tables.
performance.now = () => Date.now();

// React Native's mock of the pull to refresh control drops what it is given, so no test could
// pull. This one keeps it on the host element.
jest.mock('react-native/Libraries/Components/RefreshControl/RefreshControl', () => {
  const { createElement } = jest.requireActual<typeof ReactModule>('react');
  return {
    __esModule: true,
    default: (props: object) => createElement('RCTRefreshControl', props),
  };
});

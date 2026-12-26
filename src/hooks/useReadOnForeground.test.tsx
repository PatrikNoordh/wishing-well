import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import { AppState } from 'react-native';

import { useReadOnForeground } from './useReadOnForeground';

beforeEach(() => jest.useFakeTimers());

// A read that is answered a second after it is made, with which call it was.
function slowRead() {
  let calls = 0;
  return {
    calls: () => calls,
    read: () => {
      const call = ++calls;
      return new Promise<number>((resolve) => setTimeout(() => resolve(call), 1000));
    },
  };
}

it('cancels and makes anew what is looked at, and leaves alone what is not', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  const seen = slowRead();
  const unseen = slowRead();
  const stop = new QueryObserver(client, { queryKey: ['seen'], queryFn: seen.read }).subscribe(
    () => {},
  );
  void client.prefetchQuery({ queryKey: ['unseen'], queryFn: unseen.read });
  const { unmount } = await renderHook(() => useReadOnForeground(client));

  await act(async () => jest.mocked(AppState.addEventListener).mock.lastCall![1]('active'));
  await act(() => jest.advanceTimersByTimeAsync(2000));

  expect(seen.calls()).toBe(2);
  expect(client.getQueryData(['seen'])).toBe(2);
  expect(unseen.calls()).toBe(1);
  expect(client.getQueryData(['unseen'])).toBe(1);
  await unmount();
  expect(jest.mocked(AppState.addEventListener).mock.results[0].value.remove).toHaveBeenCalled();
  stop();
  client.clear();
});

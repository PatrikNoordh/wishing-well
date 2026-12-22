import { act, renderHook } from '@testing-library/react-native';

import { AppProviders } from '@/components/AppProviders';
import { useSaveNewWish } from '@/hooks/useSaveNewWish';
import { mock, resetMock } from '@/lib/api/mock/server';

jest.mock('@/lib/preparePhoto', () => ({ preparePhoto: async () => 'file:///small.jpg' }));

describe('useSaveNewWish', () => {
  beforeEach(() => {
    resetMock();
    mock.delayMs = 0;
  });

  it('makes one wish when it is asked twice at once', async () => {
    const before = mock.db.wishes.length;
    const { result } = await renderHook(() => useSaveNewWish(), { wrapper: AppProviders });

    await act(async () => {
      const photo = { uri: 'file:///camera.jpg' };
      await Promise.all([result.current.save(photo), result.current.retry()]);
    });

    expect(mock.db.wishes).toHaveLength(before + 1);
    expect(result.current.state.status).toBe('saved');
  });
});

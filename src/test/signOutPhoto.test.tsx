// A photo Android held, not yet taken by Add, must not be left for the next person.
import { act, renderHook } from '@testing-library/react-native';

import { AppProviders } from '@/components/AppProviders';
import { useSession } from '@/contexts/AuthContext';
import { resetMock } from '@/lib/api/mock/server';
import { keepRecoveredPhoto, peekRecoveredPhoto } from '@/lib/recoveredPhoto';

it('is dropped on sign-out', async () => {
  resetMock();
  const { result } = await renderHook(useSession, { wrapper: AppProviders });
  keepRecoveredPhoto({ uri: 'file:///photo.jpg' });

  await act(() => result.current.signOut());

  expect(peekRecoveredPhoto()).toBeNull();
});

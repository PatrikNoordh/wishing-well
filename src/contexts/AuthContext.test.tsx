import { renderHook } from '@testing-library/react-native';

import { AppProviders } from '@/components/AppProviders';
import { mock, resetMock } from '@/lib/api/mock/server';

import { useAuth, useSession } from './AuthContext';

// Both are mistakes in the code that calls, which must not pass as "signed out".
describe('the session hooks', () => {
  beforeEach(() => resetMock());

  it('refuses to be read outside the provider', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});

    await expect(renderHook(useSession)).rejects.toThrow('useSession needs an AuthProvider');
  });

  it('gives no user while no one is signed in', async () => {
    mock.userId = null;
    jest.spyOn(console, 'error').mockImplementation(() => {});

    await expect(renderHook(useAuth, { wrapper: AppProviders })).rejects.toThrow(
      'useAuth needs someone signed in',
    );
  });
});

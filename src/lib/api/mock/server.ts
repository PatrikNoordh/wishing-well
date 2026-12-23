// The stand-in for Supabase while there is no project. Only src/lib/api/ and the developer
// screen may reach it. It holds made-up data, so it refuses to run in a release build.
import { MOCK_DELAY_MS } from '@/lib/constants';

import { ApiError } from '../errors';
import type { Db } from './db';
import { createSeed, PEOPLE } from './seed';

export type MockNetwork = 'online' | 'failing' | 'offline';

export type MockSignInCode = 'works' | 'wrong' | 'expired';

export type MockUpload = 'works' | 'slow' | 'failing';

export const mock = {
  db: createSeed(),
  // Who the session belongs to, or null when signed out. In the real app the client holds it.
  userId: null as string | null,
  // What the next check of a sign-in code answers. Any code works unless changed.
  signInCode: 'works' as MockSignInCode,
  network: 'online' as MockNetwork,
  // How photo uploads go, apart from the network, so the rest of the app can be used meanwhile.
  upload: 'works' as MockUpload,
  delayMs: MOCK_DELAY_MS,
};

export function setMockNetwork(network: MockNetwork) {
  mock.network = network;
}

export function setMockUpload(upload: MockUpload) {
  mock.upload = upload;
}

export function setMockSignInCode(outcome: MockSignInCode) {
  mock.signInCode = outcome;
}

/** Fails loudly, so made-up people never reach a build for the family's phones. */
export function assertMockAllowed() {
  if (!__DEV__) {
    throw new Error(
      'This build has only mock data. Connect the app to Supabase before a release build.',
    );
  }
}

export function resetMock(db: Db = createSeed()) {
  mock.db = db;
  mock.userId = PEOPLE.owner.id;
  mock.network = 'online';
  mock.upload = 'works';
  mock.signInCode = 'works';
}

// Plain data only, so a caller never holds a row of the store itself.
function copy<T>(value: T): T {
  return value === undefined ? value : JSON.parse(JSON.stringify(value));
}

/** One request that needs no session, such as the two of signing in. */
export async function anonymousRequest<T>(run: (db: Db) => T): Promise<T> {
  assertMockAllowed();
  const { network, delayMs, db } = mock;
  if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
  if (network === 'offline') throw new ApiError('network');
  if (network === 'failing') throw new ApiError('unknown');
  return copy(run(db));
}

/**
 * One request. It carries the caller it was made by, as a real one carries its token, so an
 * answer that arrives after a switch is still the first person's and never the next one's.
 */
export async function request<T>(run: (db: Db, caller: string) => T): Promise<T> {
  const { userId } = mock;
  return anonymousRequest((db) => {
    if (userId === null) throw new ApiError('not_signed_in');
    return run(db, userId);
  });
}

// The stand-in for Supabase while there is no project. Only src/lib/api/ and the developer
// screen may reach it. It holds made-up data, so it refuses to run in a release build.
import { MOCK_DELAY_MS } from '@/lib/constants';

import { ApiError } from '../errors';
import type { Db } from './db';
import { createSeed, PEOPLE } from './seed';

export type MockNetwork = 'online' | 'failing' | 'offline';

export const mock = {
  db: createSeed(),
  // Who the session belongs to. In the real app the client holds it.
  userId: PEOPLE.owner.id as string | null,
  network: 'online' as MockNetwork,
  delayMs: MOCK_DELAY_MS,
};

export function setMockNetwork(network: MockNetwork) {
  mock.network = network;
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
}

// Plain data only, so a caller never holds a row of the store itself.
function copy<T>(value: T): T {
  return value === undefined ? value : JSON.parse(JSON.stringify(value));
}

/**
 * One request. It carries the caller it was made by, as a real one carries its token, so an
 * answer that arrives after a switch is still the first person's and never the next one's.
 */
export async function request<T>(run: (db: Db, caller: string) => T): Promise<T> {
  assertMockAllowed();
  const { userId, network, delayMs, db } = mock;
  if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
  if (network === 'offline') throw new ApiError('network');
  if (network === 'failing') throw new ApiError('unknown');
  if (userId === null) throw new ApiError('not_signed_in');
  return copy(run(db, userId));
}

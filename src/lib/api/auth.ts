// The two steps of signing in with an emailed code. No email is sent, stored or logged: any six
// digits work, and the address only decides who the person is. Supabase Auth takes over in
// WISH-7.
import { z } from 'zod';

import { SIGN_IN_CODE_LENGTH } from '@/lib/constants';

import { ApiError } from './errors';
import { parseInput } from './input';
import { addUser } from './mock/db';
import { anonymousRequest, mock } from './mock/server';
import { mockUserId } from './mock/signIn';

const email = z.string().trim().toLowerCase().pipe(z.email());
const code = z.string().regex(new RegExp(`^\\d{${SIGN_IN_CODE_LENGTH}}$`));

export const isEmail = (value: string) => email.safeParse(value).success;

export async function sendSignInCode(address: string): Promise<void> {
  parseInput(email, address);
  await anonymousRequest(() => undefined);
}

/** Answers who signed in. The session is taken over by the caller (useAuth). */
export async function verifySignInCode(address: string, typed: string): Promise<string> {
  const to = parseInput(email, address);
  parseInput(code, typed);
  return anonymousRequest((db) => {
    const outcome = mock.signInCode;
    // Once, so the next try can be seen to work.
    mock.signInCode = 'works';
    if (outcome !== 'works') {
      throw new ApiError(outcome === 'wrong' ? 'code_wrong' : 'code_expired');
    }
    const userId = mockUserId(to);
    if (!db.profiles.some((p) => p.id === userId)) addUser(db, userId, '');
    return userId;
  });
}

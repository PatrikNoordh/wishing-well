import { z } from 'zod';

import { DISPLAY_NAME_MAX_LENGTH } from '@/lib/constants';
import { hasEmailAddress, isVisibleName } from '@/lib/profileForm';

import { ApiError } from './errors';
import { parseInput, requiredText } from './input';
import { canSeeProfile } from './mock/rules';
import { request } from './mock/server';
import type { Profile } from './types';

const profileChanges = z
  .object({
    // The database takes any text: that a name can be read and is no email address is checked
    // here only.
    display_name: requiredText(DISPLAY_NAME_MAX_LENGTH).refine(
      (name) => isVisibleName(name) && !hasEmailAddress(name),
    ),
    birthday: z.iso.date().nullable(),
  })
  .partial();

export type ProfileChanges = z.input<typeof profileChanges>;

export function fetchProfile(personId: string): Promise<Profile | null> {
  return request(
    (db, me) => db.profiles.find((p) => p.id === personId && canSeeProfile(db, me, p.id)) ?? null,
  );
}

/** The caller's own profile: there is no other one to change. */
export async function updateProfile(changes: ProfileChanges): Promise<Profile> {
  const fields = parseInput(profileChanges, changes);
  return request((db, me) => {
    const profile = db.profiles.find((p) => p.id === me);
    if (!profile) throw new ApiError('not_allowed');
    Object.assign(profile, fields);
    return profile;
  });
}

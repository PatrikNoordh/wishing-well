import type { ProfileChanges } from '@/lib/api/profiles';
import type { Profile } from '@/lib/api/types';
import { hasBirthYear, parseBirthday } from '@/lib/birthday';

/** The typed name and birthday, as onboarding and "Edit profile" hold them. */
export type ProfileForm = { name: string; day: string; month: string; year: string };

export type ProfileFormErrors = { name?: 'required' | 'email'; birthday?: 'date' | 'year' };

type ProfileFields = { display_name: string; birthday: string | null };

export const EMPTY_PROFILE_FORM: ProfileForm = { name: '', day: '', month: '', year: '' };

// Also inside other words, as in "Eve <eve@example.com>".
const EMAIL_ADDRESS = /[^\s@]+@[^\s@]+\.[^\s@]+/;

/** A name others see is never an email address. */
export const hasEmailAddress = (name: string) => EMAIL_ADDRESS.test(name);

export function profileFormOf({
  display_name,
  birthday,
}: Pick<Profile, 'display_name' | 'birthday'>): ProfileForm {
  if (!birthday) return { ...EMPTY_PROFILE_FORM, name: display_name };
  const [year, month, day] = birthday.split('-');
  return {
    name: display_name,
    day: String(Number(day)),
    month: String(Number(month)),
    year: hasBirthYear(birthday) ? year : '',
  };
}

export function parseProfileForm(
  { name, day, month, year }: ProfileForm,
  today = new Date(),
): { ok: true; fields: ProfileFields } | { ok: false; errors: ProfileFormErrors } {
  const display_name = name.trim();
  const birthday = parseBirthday(day, month, year, today);
  const errors: ProfileFormErrors = {};
  if (!display_name) errors.name = 'required';
  else if (hasEmailAddress(display_name)) errors.name = 'email';
  if (birthday === undefined) {
    // The day and month are fine without it, so the year is what is wrong.
    const yearIsWrong = typeof parseBirthday(day, month, '', today) === 'string';
    errors.birthday = yearIsWrong ? 'year' : 'date';
  }
  if (errors.name || birthday === undefined) return { ok: false, errors };
  return { ok: true, fields: { display_name, birthday } };
}

/** Only what was changed: the profile may have moved on since the form opened. */
export function changedProfileFields(start: ProfileForm, fields: ProfileFields): ProfileChanges {
  const changes: ProfileChanges = {};
  if (fields.display_name !== start.name.trim()) changes.display_name = fields.display_name;
  // As dates, so that "03" for March is no change.
  if (fields.birthday !== parseBirthday(start.day, start.month, start.year)) {
    changes.birthday = fields.birthday;
  }
  return changes;
}

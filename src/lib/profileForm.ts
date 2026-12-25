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

// Characters that show nothing: spaces, joiners, direction marks, fillers, the blank braille
// pattern, variation selectors and tags.
const INVISIBLE =
  /[\s\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180F\u200B-\u200F\u202A-\u202E\u2060-\u206F\u2800\u3164\uFE00-\uFE0F\uFFA0]|\uDB40[\uDC00-\uDFFF]/g;

/** Whether anyone could read the name, or whether it would be a blank among their contacts. */
export const isVisibleName = (name: string) => name.replace(INVISIBLE, '') !== '';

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
  if (!isVisibleName(display_name)) errors.name = 'required';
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

/**
 * What earlier tries sent and the form has since put back. Written again only where the profile
 * now holds what was sent: that try went through though its answer was lost. A field that holds
 * anything else was not reached, or has been changed elsewhere, and is left alone.
 */
export function putBack(
  sent: ProfileChanges[],
  fields: ProfileFields,
  current: Pick<Profile, 'display_name' | 'birthday'>,
): ProfileChanges {
  const changes: ProfileChanges = {};
  if (sent.some(({ display_name }) => display_name === current.display_name)) {
    changes.display_name = fields.display_name;
  }
  if (sent.some(({ birthday }) => birthday === current.birthday)) {
    changes.birthday = fields.birthday;
  }
  return changes;
}

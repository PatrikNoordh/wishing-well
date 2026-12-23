import { BIRTH_YEAR_MIN, BIRTH_YEAR_UNKNOWN, DAY_MS } from '@/lib/constants';

/** Whether the person gave a year with their birthday. */
export const hasBirthYear = (birthday: string) => !birthday.startsWith(`${BIRTH_YEAR_UNKNOWN}-`);

/**
 * The typed day, month and year as the date the profile holds: null when all are left empty,
 * undefined when they are not a birthday.
 */
export function parseBirthday(
  day: string,
  month: string,
  year: string,
  today = new Date(),
): string | null | undefined {
  const [d, m, y] = [day, month, year].map((part) => part.trim());
  if (!d && !m && !y) return null;
  if (!/^\d{1,2}$/.test(d) || !/^\d{1,2}$/.test(m) || !/^(\d{4})?$/.test(y)) return undefined;
  if (y && (Number(y) < BIRTH_YEAR_MIN || Number(y) > today.getFullYear())) return undefined;
  const fullYear = y ? Number(y) : BIRTH_YEAR_UNKNOWN;
  const date = new Date(fullYear, Number(m) - 1, Number(d));
  // A day that does not exist, such as 31 April, rolls over into another month.
  if (date.getMonth() !== Number(m) - 1 || date.getDate() !== Number(d)) return undefined;
  if (y && date > today) return undefined;
  return `${fullYear}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
}

/** Whole days until the next time it is that day on the phone's calendar. 0 is today. */
export function daysUntilBirthday(birthday: string, today = new Date()): number {
  const [, month, day] = birthday.split('-').map(Number);
  // In UTC, so a change to or from summer time does not make a day shorter. 29 February
  // becomes 1 March in a year without it.
  const now = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const inYear = (year: number) => Date.UTC(year, month - 1, day);
  const thisYear = inYear(today.getFullYear());
  const next = thisYear >= now ? thisYear : inYear(today.getFullYear() + 1);
  return Math.round((next - now) / DAY_MS);
}

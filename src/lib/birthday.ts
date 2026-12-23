import { DAY_MS } from '@/lib/constants';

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

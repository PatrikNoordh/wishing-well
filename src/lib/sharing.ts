// What it takes to share one of my lists another way. It only plans: RLS decides who sees what.
import type { ListShareMode } from '@/lib/api/types';

export type ShareChoice = 'onlyMe' | 'contacts' | 'people' | 'link';

const CHOICES = {
  private: 'onlyMe',
  contacts: 'contacts',
  people: 'people',
  link: 'link',
  public: 'link',
} as const satisfies Record<ListShareMode, ShareChoice>;

export const choiceOf = (share: ListShareMode): ShareChoice => CHOICES[share];

// The checkboxes that were tapped: who, and what it was left as.
export type Ticks = ReadonlyMap<string, boolean>;

/**
 * The ticks after a tap on `id`. `read` is what the box says without one: a box tapped back to
 * that was not changed, so it follows the reads again.
 */
export function toggled(ticks: Ticks, id: string, read: boolean): Ticks {
  const next = new Map(ticks);
  const value = !(ticks.get(id) ?? read);
  if (value === read) next.delete(id);
  else next.set(id, value);
  return next;
}

/** `ids` with the taps applied, sorted so that two of them can be compared. */
export const ticked = (ids: readonly string[], ticks: Ticks) =>
  [...new Set([...ids, ...ticks.keys()])].filter((id) => ticks.get(id) ?? true).sort();

export const sameIds = (a: readonly string[], b: readonly string[]) =>
  [...a].sort().join() === [...b].sort().join();

/**
 * The choice made for one wish or list itself, as one value: a share or an audience, and under
 * "people" who is chosen. A sheet says what it showed with it, and writes over nothing else.
 */
export const ownChoice = (mode: string, chosen: readonly string[]) =>
  mode === 'people' ? `people:${[...chosen].sort().join()}` : mode;

/**
 * Whether saving `asked` writes over nothing the sheet did not show: the choice is still the one
 * `seen`, or already the one asked for, or, between two sets of chosen people, on the way from
 * one to the other, as after a try that stopped half way. All three are ownChoice().
 */
export function standsOn(now: string, seen: string, asked: string) {
  if (now === seen || now === asked) return true;
  if (![now, seen, asked].every((choice) => choice.startsWith('people:'))) return false;
  const [has, before, after] = [now, seen, asked].map((choice) =>
    choice.slice('people:'.length).split(',').filter(Boolean),
  );
  return (
    has.every((id) => before.includes(id) || after.includes(id)) &&
    before.every((id) => !after.includes(id) || has.includes(id))
  );
}

export type ShareWrite =
  | { kind: 'remove' | 'add'; personId: string }
  | { kind: 'share'; share: 'private' | 'contacts' | 'people' | 'link' };

/**
 * The writes, in the order that never lets too many see the list when one of them fails: people
 * are taken out first, then added, and the choice itself is switched last. Chosen people count
 * only while the list is shared with them, so until the switch they change nothing, unless it
 * already is: then each one added is one of those chosen. A list already shared by link keeps its
 * link: it is not written to.
 *
 * After any change of the people the choice is written too, also when it is so already: the
 * write moves `updated_at`, which is how a save on another phone, read before this one, finds
 * that it has been passed. Nothing to change writes nothing.
 *
 * `chosen` is everyone in list_shares now, also left from an earlier choice.
 */
export function shareWrites(
  list: { share: ListShareMode; chosen: readonly string[] },
  choice: ShareChoice,
  people: readonly string[],
): ShareWrite[] {
  if (choice === 'link') {
    return choiceOf(list.share) === 'link' ? [] : [{ kind: 'share', share: 'link' }];
  }
  const share = choice === 'onlyMe' ? 'private' : choice;
  const rows: ShareWrite[] =
    choice === 'people'
      ? [
          ...list.chosen
            .filter((id) => !people.includes(id))
            .map((personId) => ({ kind: 'remove', personId }) as const),
          ...people
            .filter((id) => !list.chosen.includes(id))
            .map((personId) => ({ kind: 'add', personId }) as const),
        ]
      : [];
  return rows.length === 0 && share === list.share ? rows : [...rows, { kind: 'share', share }];
}

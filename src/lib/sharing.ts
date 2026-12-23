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

export type ShareWrite =
  | { kind: 'remove' | 'add'; personId: string }
  | { kind: 'share'; share: 'private' | 'contacts' | 'people' };

/**
 * The writes, in the order that never lets too many see the list when one of them fails: people
 * are taken out first, then added, and the choice itself is switched last. Chosen people count
 * only while the list is shared with them, so until the switch they change nothing, unless it
 * already is: then each one added is one of those chosen. Sharing by link is not offered yet.
 *
 * `chosen` is everyone in list_shares now, also left from an earlier choice.
 */
export function shareWrites(
  list: { share: ListShareMode; chosen: readonly string[] },
  choice: ShareChoice,
  people: readonly string[],
): ShareWrite[] {
  if (choice === 'link') return [];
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
  return share === list.share ? rows : [...rows, { kind: 'share', share }];
}

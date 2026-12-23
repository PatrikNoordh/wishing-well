// Two categories cannot have the same name. The database allows it: the app checks.
const comparable = (name: string) => name.trim().normalize('NFC').toLocaleLowerCase();

export const isSameCategoryName = (one: string, other: string) =>
  comparable(one) === comparable(other);

export function categoryNameProblem(
  typed: string,
  lists: readonly { id: string; title: string | null }[],
  // What the main list is shown as, which no category can be called either.
  mainName: string,
  ownId?: string,
): 'required' | 'taken' | undefined {
  const name = comparable(typed);
  if (!name) return 'required';
  const taken = lists.some(
    (list) => list.id !== ownId && comparable(list.title ?? mainName) === name,
  );
  return taken ? 'taken' : undefined;
}

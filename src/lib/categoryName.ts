// Two categories cannot have the same name. The database allows it: the app checks.
const comparable = (name: string) => name.trim().normalize('NFC').toLocaleLowerCase();

export const isSameCategoryName = (one: string, other: string) =>
  comparable(one) === comparable(other);

export function categoryNameProblem(
  typed: string,
  lists: readonly { id: string; title: string | null }[],
  // What the main list is shown as in each language, which no category can be called either:
  // the language may be changed later.
  mainNames: readonly string[],
  ownId?: string,
): 'required' | 'taken' | undefined {
  const name = comparable(typed);
  if (!name) return 'required';
  const taken = [
    ...mainNames,
    ...lists.flatMap((list) => (list.id !== ownId && list.title !== null ? [list.title] : [])),
  ].some((other) => comparable(other) === name);
  return taken ? 'taken' : undefined;
}

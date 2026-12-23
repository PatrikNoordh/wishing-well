// The wishes whose owner has pressed "Done" under "Who can see this?" since the app started.
// The first save of a new wish shares it, and must not do so over an "Only me" that was chosen:
// the database has one "only_me" for both. The form of a new wish does not outlive the app, so
// neither does this need to. Ids of wishes only, so nothing of one person shows to another.
const chosen = new Set<string>();

export const markChosen = (wishId: string) => void chosen.add(wishId);

export const wasChosen = (wishId: string) => chosen.has(wishId);

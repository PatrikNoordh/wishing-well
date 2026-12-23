// The wishes whose owner has pressed "Done" under "Who can see this?" since the app started,
// and those found written to elsewhere while they were new.
// The first save of a new wish shares it, and must not do so over an "Only me" that was chosen:
// the database has one "only_me" for both. The form of a new wish does not outlive the app, so
// neither does this need to. Ids of wishes only, so nothing of one person shows to another.
const chosen = new Set<string>();

export const markChosen = (wishId: string) => void chosen.add(wishId);

export const wasChosen = (wishId: string) => chosen.has(wishId);

// `updated_at` of a wish made under "Add", as this phone's own writes of it and of its photo left
// it. A new wish's "Save" and the writes of its photo require it, so a write made elsewhere in
// between is found. In memory, as above.
const written = new Map<string, string>();

export const keepWrittenAt = (wishId: string, at: string) => void written.set(wishId, at);

/** '' for a wish not made here, which no wish is written at. */
export const writtenAt = (wishId: string) => written.get(wishId) ?? '';

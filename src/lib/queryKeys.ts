// Every key starts with who is signed in, so one person's cached data is never another's.
const user = (userId: string) => ['user', userId] as const;

export const queryKeys = {
  all: user,
  profile: (userId: string, personId: string) => [...user(userId), 'profile', personId] as const,
  contacts: (userId: string) => [...user(userId), 'contacts'] as const,
  blocks: (userId: string) => [...user(userId), 'blocks'] as const,
  blockedPeople: (userId: string) => [...user(userId), 'blockedPeople'] as const,
  invites: (userId: string) => [...user(userId), 'invites'] as const,
  invitePreview: (userId: string, code: string) =>
    [...user(userId), 'invitePreview', code] as const,
  lists: (userId: string, ownerId: string) => [...user(userId), 'lists', ownerId] as const,
  list: (userId: string, listId: string) => [...user(userId), 'list', listId] as const,
  // The chosen people of all my lists, and below of all my wishes: each read in one go.
  listShares: (userId: string) => [...user(userId), 'listShares'] as const,
  // Who has opened the links of all my lists.
  linkAccess: (userId: string) => [...user(userId), 'linkAccess'] as const,
  // The lists of others that I have opened by link.
  openedLists: (userId: string) => [...user(userId), 'openedLists'] as const,
  // The link of one of my lists, and the names of those who have opened it.
  listLink: (userId: string, listId: string) => [...user(userId), 'listLink', listId] as const,
  listOpeners: (userId: string, listId: string) =>
    [...user(userId), 'listOpeners', listId] as const,
  listItems: (userId: string, ownerId: string) => [...user(userId), 'listItems', ownerId] as const,
  wishes: (userId: string, ownerId: string) => [...user(userId), 'wishes', ownerId] as const,
  // Without an id: every wish that has been read on its own.
  allWishes: (userId: string) => [...user(userId), 'wish'] as const,
  wish: (userId: string, wishId: string) => [...user(userId), 'wish', wishId] as const,
  wishAudiences: (userId: string) => [...user(userId), 'wishAudiences'] as const,
  // Without an owner: the reservations on everyone's wishes, to invalidate them all.
  allReservations: (userId: string) => [...user(userId), 'reservations'] as const,
  reservations: (userId: string, ownerId: string) =>
    [...user(userId), 'reservations', ownerId] as const,
  myReservations: (userId: string) => [...user(userId), 'myReservations'] as const,
  photoUrl: (userId: string, path: string) => [...user(userId), 'photoUrl', path] as const,
  // Not a read: the key of a photo's write to its wish.
  photoWrite: (userId: string) => [...user(userId), 'photoWrite'] as const,
};

/**
 * Writes of one wish with its scope run one at a time, in the order they were asked for. The
 * last write of a sharing requires that nothing was written since it read, so this phone's own
 * edit of that wish has to wait for it, or the sharing is refused. A photo's write does not wait.
 * A category's name needs none: its "Save" is held while any write of the lists is on its way.
 */
export const wishWriteScope = (userId: string, wishId: string) => ({
  id: `wish:${userId}:${wishId}`,
});

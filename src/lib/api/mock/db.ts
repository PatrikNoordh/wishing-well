import type {
  Block,
  Connection,
  Invite,
  List,
  ListItem,
  ListLink,
  ListLinkAccess,
  ListShare,
  Profile,
  Reservation,
  Wish,
  WishAudience,
} from '../types';

export type Db = {
  profiles: Profile[];
  connections: Connection[];
  blocks: Block[];
  invites: Invite[];
  lists: List[];
  list_shares: ListShare[];
  list_links: ListLink[];
  list_link_access: ListLinkAccess[];
  wishes: Wish[];
  list_items: ListItem[];
  wish_audience: WishAudience[];
  reservations: Reservation[];
  // The bucket `wish-images`: path to where the file is on the phone.
  photos: Record<string, string>;
};

export function emptyDb(): Db {
  return {
    profiles: [],
    connections: [],
    blocks: [],
    invites: [],
    lists: [],
    list_shares: [],
    list_links: [],
    list_link_access: [],
    wishes: [],
    list_items: [],
    wish_audience: [],
    reservations: [],
    photos: {},
  };
}

let ids = 0;

/** A new row id, shaped like the database's. */
export function newId(): string {
  ids += 1;
  return `00000000-0000-4000-8000-${String(ids).padStart(12, '0')}`;
}

/** 32 hex characters, like the codes of invites and list links. */
export function newCode(): string {
  return Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
}

export const now = () => new Date().toISOString();

// The touch triggers. Postgres tells writes a microsecond apart: here two in one millisecond
// must differ too.
export function laterThan(previous: string) {
  const at = now();
  return at > previous ? at : new Date(Date.parse(previous) + 1).toISOString();
}

/** What handle_new_user() does: a profile and a private main list. */
export function addUser(db: Db, id: string, displayName: string, birthday: string | null = null) {
  const createdAt = now();
  db.profiles.push({
    id,
    display_name: displayName,
    birthday,
    handle: null,
    discoverable: false,
    created_at: createdAt,
  });
  db.lists.push({
    id: newId(),
    owner_id: id,
    is_main: true,
    title: null,
    share: 'private',
    created_at: createdAt,
    updated_at: createdAt,
  });
}

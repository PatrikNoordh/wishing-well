// The rows as the schema has them (supabase/migrations/). Generated types replace these when
// the Supabase project exists (WISH-6).

export type ListShareMode = 'private' | 'contacts' | 'people' | 'link' | 'public';
export type WishAudienceMode = 'lists' | 'people' | 'only_me';

export type Profile = {
  id: string;
  display_name: string;
  birthday: string | null;
  handle: string | null;
  discoverable: boolean;
  created_at: string;
};

export type Connection = { id: string; user_a: string; user_b: string; created_at: string };

export type Block = { blocker_id: string; blocked_id: string; created_at: string };

export type Invite = {
  id: string;
  code: string;
  inviter_id: string;
  created_at: string;
  expires_at: string;
  accepted_by: string | null;
  accepted_at: string | null;
};

export type List = {
  id: string;
  owner_id: string;
  is_main: boolean;
  // null for the main list, which the app shows as "All".
  title: string | null;
  share: ListShareMode;
  created_at: string;
  updated_at: string;
};

export type ListShare = { list_id: string; person_id: string };

export type ListLink = { list_id: string; code: string; created_at: string };

export type ListLinkAccess = { list_id: string; user_id: string; created_at: string };

// Someone who has opened a list link, as its owner is told: a name and nothing else.
export type ListOpener = { user_id: string; display_name: string };

// Someone the caller has blocked: a name and nothing else.
export type BlockedPerson = { user_id: string; display_name: string };

export type Wish = {
  id: string;
  owner_id: string;
  title: string;
  note: string | null;
  url: string | null;
  price: number | null;
  currency: string | null;
  store_name: string | null;
  image_path: string | null;
  audience: WishAudienceMode;
  created_at: string;
  updated_at: string;
};

export type ListItem = { list_id: string; wish_id: string; created_at: string };

export type WishAudience = { wish_id: string; person_id: string };

export type Reservation = { wish_id: string; reserved_by: string; created_at: string };

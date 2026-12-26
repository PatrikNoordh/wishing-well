# Data safety map

How Wishing Well keeps data from being lost, left half done, or seen or changed by someone who should not. It lists where each piece of data lives, what a delete takes with it, who may read and write what, which guard stops each mistake, and the test that proves the guard works.

`/wish-data-safety` keeps this map up to date. In diff mode, run by `/wish-review-pr`, it reads this map and only the chains a branch touches. In full mode, run by `/wish-epic-close`, it rebuilds the map from the schema, the policies, the Edge Functions and the scripts.

**Last full run:** 2026-11-16, with the plan, before epic 0. Built from the one migration (`20261116000000_init.sql`) applied to a fresh Postgres 16 database after `supabase/tests/local_stub.sql`, with `supabase/tests/rls_test.sql` passing (checks 1–34). Each guard marked with a check below was also removed on purpose once, and the check failed. Two guards are a second layer that no single test can separate (see § 7).

**Rules for this file.** The repo is public, so this file holds no secrets, no real data and no open vulnerability. A gap is written down only once it has an issue or a line in `TICKETS.md`, and a gap that lets someone reach another person's data goes to an issue with the `security` label first. Once there are users outside the family, such a gap goes to a private GitHub security advisory instead.

**The two promises.** Nothing is seen by someone it was not shared with (security rule 7), and the owner of a wish never learns whether it is reserved (security rule 1). Every row in this map is read with both in mind. The sharing model is `docs/decisions/0007-sharing-model.md`; links, blocks and the prepared search are `docs/decisions/0009-links-blocks-and-search.md`.

---

## 1. Where the data lives and what a delete takes with it

| Data | Owner key | References (on delete) | Deleting it also removes |
|---|---|---|---|
| `auth.users` | `id` | — | its `profiles` row (cascade), and through it everything below. Not its photos: Storage has no foreign key |
| `profiles` | `id` = the Auth user's id | `auth.users(id)` cascade | its connections, blocks (both sides), link access, invites, lists (the main list included), wishes, and every row that names it as a chosen person or reserver (cascade). Invites it accepted keep the row with `accepted_by` set to null |
| `connections` | the pair `(user_a, user_b)`, `user_a < user_b` | `profiles(id)` cascade, both sides | through the trigger `connections_cleanup`: each side's reservations on the other's wishes, and each side's rows in the other's `wish_audience`, `list_shares` and `list_link_access` (checks 24, 25, 35) |
| `blocks` | `blocker_id`; the pair `(blocker_id, blocked_id)` is the key, never yourself | `profiles(id)` cascade, both sides | nothing. Creating one runs `blocks_cleanup` (check 33). Lifting one brings nothing back |
| `invites` | `inviter_id` | `profiles(id)` cascade · `accepted_by` → `profiles(id)` set null | nothing |
| `lists` | `owner_id`; one main list per owner (`is_main`, partial unique index) | `profiles(id)` cascade | its `list_shares` and `list_items` (cascade). **Not its wishes**: deleting a category leaves them in "All". The main list cannot be deleted while the profile exists (`main_list_protected`, check 17) |
| `list_links` | the list's owner; one code per list | `lists(id)` cascade | nothing. Made by `lists_link_lifecycle` when `share` becomes `link`, deleted when it stops, given a new code by `regenerate_list_link()` (checks 26, 29, 30) |
| `list_link_access` | the person who opened the link, `(list_id, user_id)` | `lists(id)` cascade · `profiles(id)` cascade | nothing. Cleared on a new code, when the list stops being shared by link, when the contact between the owner and that person ends, and by a block (checks 29, 30, 33, 35) |
| `list_shares` | the list's owner | `lists(id)` cascade · `profiles(id)` cascade | nothing |
| `wishes` | `owner_id` | `profiles(id)` cascade | its `list_items`, `wish_audience` and reservation (cascade). Not its photo |
| `list_items` | the list's and the wish's owner (always the same, `owner_mismatch`) | `lists(id)` cascade · `wishes(id)` cascade | nothing |
| `wish_audience` | the wish's owner | `wishes(id)` cascade · `profiles(id)` cascade | nothing |
| `reservations` | `reserved_by`; one per wish (`wish_id` is the key) | `wishes(id)` cascade · `profiles(id)` cascade | nothing |
| `storage.objects`, bucket `wish-images` | the first folder of the path, `<owner_id>/<file>` | none to the tables | nothing. Private bucket, JPEG/PNG/WebP, at most 5 MB |

**On the phone.** `expo-sqlite` holds the chosen language and theme and whether the hint about sharing has been answered (`src/lib/settings.ts`). While the camera or the gallery is open it also holds the signed-in person's id, with the category or wish id the photo is for. It is cleared when the picker answers, at the next start when Android holds no photo, and on log out (`src/lib/cameraTarget.ts`, § 5). Photos on their way are kept in memory only. No email address is stored or logged.

**Kept in step by the database, not by the client** (security rule 5):

- `lists.owner_id`, `wishes.owner_id` and `reservations.reserved_by` default to `auth.uid()` and are not in any grant (checks 16, 22). Owners and `is_main` never change (`owner_change_not_allowed`; `is_main` not granted, check 17).
- The main list is created by `handle_new_user` (check 1), has no title (check constraint, check 17), holds no items (`main_list_has_no_items`, check 17) and cannot be deleted while the account exists (`main_list_protected`, check 17).
- A category holds only its owner's wishes (`owner_mismatch` and the `list_items_insert` policy, check 16).
- `wishes.image_path` must start with the owner's id (`image_path_not_owned`, check 17).
- Link codes and link access are only written by the database: `lists_link_lifecycle`, `open_list_link()` and `regenerate_list_link()`. No client grant on insert or update (checks 26–30).
- `profiles.handle` is lower case, 3–30 of `a-z 0-9 . _`, and unique; `discoverable` is off by default (check 32).
- Connections are only written by `accept_invite()` (checks 7, 8). An invite lasts at most 7 days (`invites_max_7_days`, check 4).

### The delete chains

| What is deleted | How | Order, and what a failure leaves |
|---|---|---|
| A reservation | "Undo": `unreserve_wish()`, which removes only the caller's own | one row (check 21) |
| A wish | client delete by the owner | the row, its category memberships, chosen people and reservation in one statement (cascade). The app deletes the photo's file first (`useDeleteWish`): if that fails the wish stays with its photo. If the row then cannot be deleted, the wish stays with a path to a removed file, which shows as no photo; deleting again finishes. The same is left if the session ends between the two: the row is then not deleted, as whoever is signed in by then, and the owner finds the wish without its photo (`src/lib/api/deleteWish.test.ts`, `src/test/screens/wishScreen.test.tsx`, `src/test/rules/slowWrites.test.tsx`, on mock data) |
| A category (made) | client insert by the owner, on "Save" (`useCreateList`) | the lists are read first, and one of the same name is taken as made, so a retry after a lost answer adds no second one. Nothing is written once the session that asked is over (`src/test/screens/categories.test.tsx`, on mock data) |
| A category (renamed) | client update of `lists.title` by the owner, on "Save" (`useRenameList`) | one statement. The lists are read first, and a name another category has taken on another phone is refused; when they cannot be read the rename goes ahead. What is left: two phones taking the same name at the same moment. Nothing is written once the session that asked is over (`src/test/screens/categories.test.tsx`, on mock data) |
| A category | client delete by the owner, after a question | the list, its shares, its link with who opened it, and its memberships in one statement. Its wishes stay in "All". Another person's list is matched by nothing, and "All" is refused (`main_list_protected`) (`src/lib/api/categories.test.ts`, `src/test/screens/categories.test.tsx`, on mock data) |
| Wishes into and out of categories (several writes) | client insert and delete on `list_items` by the owner, on "Done" (`useFileWishes`) | one row at a time, only what differs from what was read, all removals before any addition, so that half way too few see a wish and never too many. It stops at the first failure, says so, and reads the categories, wishes and memberships again, so that a wish or category deleted on another phone leaves the sheet and "Done" again writes what is left. A sheet whose own category is gone says so and offers no "Done". No write starts once the session that asked is over (`src/test/screens/categories.test.tsx`, on mock data) |
| Sharing a list (several writes) | client insert and delete on `list_shares`, then update of `lists.share`, by the owner, on "Done" (`useShareList`) | the list and its chosen people are read first, then people are taken out, then added, and the choice is switched last, so that half way nobody sees the list who saw it neither before nor after, and only a chosen person is new. Rows left from an earlier choice count for nothing until the switch. A list found shared by link is not taken off it unless the owner has said so, and the switch is written only while the list has not been written to since it was read (`updateListShare` with the share and `updated_at` it had), so a link made on another phone meanwhile is not ended unasked. Only the boxes that were tapped are changed: where that would not be what the sheet showed, because another phone took someone out or put someone in, nothing is written, the sheet shows what is read now and "Done" is pressed again. Two phones (below) applies. After the writes the list is read once more, and the sheet closes only if it is what the sheet said. What is left: what Two phones names, and, once the owner has said that the link may end, a new code made for it on another phone, which ends too. It stops at the first failure, says so, and "Done" again finishes. No write starts once the session that asked is over (`src/test/screens/sharing.test.tsx` breaks every change at each write, `src/test/rules/twoPhones.test.tsx`, `src/test/rules/twoPhonesWhileReading.test.tsx`, on mock data) |
| Who sees one wish (several writes) | client insert and delete on `wish_audience`, then update of `wishes.audience`, by the owner, on "Done" (`useShareWish`) | the wish and everything that decides who sees it are read first, and nothing is written unless the choice still comes to what the sheet showed. People are taken out, then added, and the choice is switched last and only while the wish has not been written to since it was read, so that with one phone, half way nobody sees the wish who saw it neither before nor after. Rows left from an earlier choice count for nothing until the switch. Two phones (below) applies. After the writes it is read once more, and the sheet closes only if it is what the sheet said. What is left: what Two phones names. No write starts once the session that asked is over (`src/test/screens/whoCanSee.test.tsx` breaks the changes at each write, `src/lib/audience.access.test.ts`, `src/test/rules/twoPhones.test.tsx`, `src/test/rules/twoPhonesWhileReading.test.tsx`, on mock data) |
| A connection | client delete by either side: "Remove contact" on the contact's page, after a question (`useRemoveContact`) | the connection, then the cleanup trigger in the same transaction (checks 24, 35). A reservation or a choice of a person being written at that instant is waited for and then removed with the rest (races 18–39). Link access goes too, but the link still works for whoever has it, and the question says so. It reads the same whether or not anything is reserved between the two (`src/test/screens/personScreen.test.tsx`, on mock data) |
| A block (created) | client insert by the blocker | the pair's lock (`blocks_lock`), the block, then `blocks_cleanup` in the same transaction: the connection (and through it `connections_cleanup`), link access both ways, reservations both ways (check 33; races 7–15, 28–31, 36–41) |
| A link | the owner sets `share` away from `link`, or asks for a new link | the code and every access row in the same statement (checks 29, 30), also the access of someone opening it at that instant (races 1–6) |
| A new link ("New link", `useRegenerateListLink`) | the link is read, and `regenerate_list_link()` is called only if it is still the one on screen at the press and the session that asked is still on | one statement in the database. A failure of the read before the call is told as not made; a lost answer of the call as not confirmed. Either way the link is read again. What two phones can still do is in Two phones (`src/test/screens/linkSharing.test.tsx`, `src/test/rules/twoPhonesLink.test.tsx`, on mock data) |
| An invite | client delete by the inviter: "Revoke" on People (`useRevokeInvite`) | one row. The contacts are read again too, so an invite accepted before the press shows its contact (`src/test/screens/peopleScreen.test.tsx`, on mock data) |
| An account | the `delete-account` Edge Function (WISH-10) | the photo folder first, then the Auth user with the service role; the rest cascades in one statement, the main list included (check 34). If the folder delete fails, nothing else is deleted and the call can be repeated |

**Two phones, one owner** (sharing a list and who sees one wish). "Done" compares the list's or the wish's own choice (the share or audience and, under chosen people, who) as read now with what stood at the sheet's first tap, or at the press when nothing was tapped. No tap is taken while the sheet reads, so at the first tap there is a choice it showed. After the message below, it compares with what it reads next instead. What was tapped stays on screen then, so the next "Done" answers the message, not a choice the sheet has drawn. It writes only if that is the same, or is what "Done" asks for, or is chosen people half way between the two. Otherwise nothing is written and the sheet says so; what was tapped stays, and the next "Done" is the owner's answer to that message. The last write of a save is conditional on `updated_at`, and every save that changes anything ends with it, so the choice of a save completed elsewhere after the read is not written over. What a client cannot close, as it takes a database function that does a save as one step:

- Chosen people are added and removed one at a time, without a condition. A save completed elsewhere between this one's read and its last write is followed by this one's remaining additions and removals, also though the last write is then refused and the sheet says that it has changed, or that it could not be saved. If the choice saved there is chosen people, those added here see it and those removed here do not.
- A save elsewhere that has not made its last write (still on its way, or failed half way) has left no mark on the list or wish. Under chosen people its additions and removals are seen at the read; under another choice, or made after the read, this save goes on over them. A save still on its way is then refused at its last write, if this one wrote the choice.
- A save completed elsewhere after this one stands, as the later choice.

A side effect, accepted on 2026-12-23: every save that changes who a list is shared with moves the list's `updated_at`, also when only the chosen people change. Someone who can already see the list can read that column, so they could tell that something about the list changed and when, but not what, nor who was added or removed. No screen shows it.

This phone's own edit of a wish's fields and its "Done" on the same wish take turns: whichever is asked for second waits for the first (`wishWriteScope`), so the edit does not get the sharing refused. Another wish does not wait (`src/test/rules/ownEditWhileSharing.test.tsx`). A category's "Rename" has its "Save" held until no write of the lists is on its way.

That wait has no time limit yet (`TICKETS.md`, WISH-36): if the first of the two is never answered, the second is not sent, and is lost if the app is closed. While "New link" is unanswered every choice in the "Share" sheet is off, so the link cannot be stopped from there meanwhile. Neither "Done", "New link" nor an edit of a wish's fields is held for want of network: when its turn comes it is sent, and without network it fails, says so and is not sent again on its own (`networkMode: 'always'`, `src/test/rules/offlinePresses.test.tsx`).

A link has a limit of the same kind, as it is read and then acted on. "New link": a link made on another phone between this phone's read and its own call is replaced too, and one that another phone ended there is refused by the database (`list_not_shared_by_link`). "Copy link" and "Share" read the link at the press. Nothing is handed out if this phone reads another link or another sharing before that read is answered, if "New link", or a "Done" that ends the link, is pressed on this phone before the link is handed to the clipboard or the share sheet, or if the sheet is left (`src/test/rules/linkActionsOverlap.test.tsx`, `src/test/rules/twoPhonesLink.test.tsx`). What can still be handed out dead: a link replaced or ended on another phone that this phone has not read yet, and one already in the clipboard or the share sheet when it ends. An old link shows nobody anything. A screen already open re-reads when the app comes back to the front, when it is shown again, on a pull and on reconnect.

One phone can meet the message still: if a wish's photo is written to it while "Done" on the same wish is saving, the last write is refused and the sheet says that it has changed. The next "Done" saves (`src/test/rules/privateUntilSaved.test.tsx`).


---

## 2. Who may read and write

### Rows (RLS) and table privileges

Every table in `public` has RLS on. `anon` has no privilege on any of them (check 2).

**Rule for migrations: `profiles`, `connections`, `wishes` and `lists` are read by named columns.** `authenticated` has `select` on each of their columns by name and never on the whole table. A migration that adds a column to one of them grants `select` on it in the same migration, and no migration grants the whole table again. The same goes for any table a new foreign key on `reservations` points at. `rls_test.sql` checks 44 and 45 fail otherwise. Race 46 compares, before a reservation, after it and after "Undo", the column values the owner can select, what the owner's own functions answer and how a try to reserve is refused. `list_items`, `list_shares` and `wish_audience` keep `select` on the whole table: nothing a reservation does reaches them, and no foreign key points at them.

**Reservations are read through functions, never from the table.** `authenticated` may only add a row ("I'll buy it"), and asks nothing of it back. The reservations on a person's wishes come from `reservations_of()`, the caller's own from `my_reservations()`, and "Undo" is `unreserve_wish()`. Each looks up only the caller's own reservations and those on wishes the caller can see, so a call does as much for a taken wish as for a free one (check 52). The policies for reading and removing rows stay on the table and say what the functions answer, but nobody is granted either; a migration must not grant them again (check 46).

**Whose name "Reserved" carries.** A reservation gives the reserver's id, never a name. The app names them only from the caller's own contacts, so anyone else reads "Reserved" alone, also someone whose profile the caller could read for another reason (the owner of a list opened by link). Once reading the contacts again has failed, kept names are not used either. That is what is shown, not access control: which profiles can be read is decided by `can_see_profile()` (`src/test/screens/reservedName.test.tsx`).

| Table | Policies | `authenticated` may | Column grants (insert / update) |
|---|---|---|---|
| `profiles` | select: `can_see_profile` (self; or not blocked and a contact or the owner of a list the caller can see); update: self | select (named columns), update | update `display_name, birthday, handle, discoverable` only (checks 9, 27, 32) |
| `blocks` | select, insert, delete: the blocker | select, insert, delete | insert `blocked_id` only (check 33) |
| `connections` | select and delete: either side | select (named columns), delete | none: created only by `accept_invite()` (check 8) |
| `invites` | select, insert, delete: the inviter | select, insert, delete | insert `expires_at` only, and only shorter than 7 days (checks 3–5) |
| `lists` | select: owner or `can_view_list`; insert, update, delete: owner | select (named columns), insert, update, delete | insert and update `title, share` (checks 10–12, 16, 17) |
| `list_links` | select: the list's owner | select | none (checks 26, 29) |
| `list_link_access` | select and delete: the person themself or the list's owner | select, delete | none: written by `open_list_link()` (checks 27, 28) |
| `list_shares` | select, insert, delete: the list's owner; insert only for a contact | select, insert, delete | insert `list_id, person_id` (check 15) |
| `wishes` | select: owner or `can_view_wish`; insert, update, delete: owner | select (named columns), insert, update, delete | insert and update `title, note, url, price, currency, store_name, image_path, audience` (checks 10–13, 16) |
| `list_items` | select: the list's owner, or someone who `can_view_list` **and** `can_view_wish`; insert: owner of both; delete: the list's owner | select, insert, delete | insert `list_id, wish_id` (checks 12, 14, 16) |
| `wish_audience` | select, insert, delete: the wish's owner; insert only for a contact | select, insert, delete | insert `wish_id, person_id` (check 15) |
| `reservations` | select: the reserver, or anyone who `can_view_wish` and does not `owns_wish`; insert: as self, on a wish you can see and do not own; delete: the reserver | insert only: reading and removing go through functions | insert `wish_id` only (checks 18–22, 46) |
| `storage.objects` in `wish-images` | select: own folder, or `can_view_image`; insert, update, delete: own folder | Storage API | — (check 23) |

### Security definer functions

Each runs past RLS to answer one question about the caller, or to do one controlled write.

| Function | What it does | Who may run it |
|---|---|---|
| `is_connected(other)` | Is the caller a contact of `other`? | `authenticated` |
| `owns_list(list)`, `owns_wish(wish)` | Does the caller own it? | `authenticated` |
| `is_blocked(other)` | Has either of the two blocked the other? | `authenticated` |
| `can_view_list(list)` | Owner; or signed in, not blocked, and by `share`: `contacts` → a current contact; `people` → a current contact in `list_shares`; `link` → has opened the current link; `public` → anyone; `private` → no | `authenticated` (checks 10–12, 24–31, 33) |
| `can_view_wish(wish)` | **The one place that decides who sees a wish.** Owner; or signed in, not blocked, and: `only_me` → no; `people` → a current contact chosen in `wish_audience`; `lists` → can see the owner's main list or a category the wish is in. Used by wishes, list items, reservations and photos | `authenticated` (checks 10–14, 18, 21, 23–28, 31, 33) |
| `can_see_profile(person)` | Self; or not blocked and a contact, or the owner of a list the caller can see. Being findable does **not** open the profile | `authenticated` (checks 9, 27, 32, 33) |
| `can_view_image(path)` | Is there a wish the caller can see that uses this photo? | `authenticated` (check 23) |
| `preview_invite(code)` | Inviter's name and expiry for a valid code, to a signed-in caller | `authenticated` (check 5) |
| `accept_invite(code)` | Takes the pair's lock before it locks the invite, checks the invite and the caller, creates the connection once, marks the invite used. Across a block it answers `invite_not_found` | `authenticated` (checks 4–7, 33, 40; races 10–12, 16, 17) |
| `open_list_link(code)` | For a signed-in caller and a current code, not across a block: records access and returns the list and owner. Otherwise `link_not_found`. Takes the pair's lock, then locks the list and the link until the access is written | `authenticated` (checks 26–30, 33, 40; races 1–9) |
| `list_openers(list)` | The id and name, never the birthday, of each who has opened the list's link, to the list's owner only, nobody across a block | `authenticated` (check 36) |
| `blocked_people()` | The id and current name, never the birthday, of each the caller has blocked | `authenticated` (check 37) |
| `reservations_of(owner)` | The reservations on that person's wishes: the caller's own, also on a wish no longer shared with them, and the others' on wishes the caller `can_view_wish`. Nothing when asked about yourself or nobody | `authenticated` (checks 18, 19, 47–52) |
| `my_reservations()` | What the caller has reserved, also on a wish no longer shared with them | `authenticated` (checks 18, 19, 47–51) |
| `unreserve_wish(wish)` | Removes the caller's own reservation on the wish. Anything else, or no such wish, answers the same: nothing | `authenticated` (checks 20, 21, 47, 49–52; races 46, 47) |
| `lock_pair(a, b)` | One lock for two people until the transaction ends | nobody directly (check 39) |
| `hold_contact(a, b)` | Are the two contacts? Holds both profiles, then the contact, until the transaction ends, so that neither an account deletion nor the end of the contact goes past whoever asked | nobody directly (check 42) |
| `regenerate_list_link(list)` | Owner only (`not_allowed`); gives the list a new code and clears all access (`list_not_shared_by_link` if not shared by link) | `authenticated` (check 29) |
| `search_profiles(query)` | *Prepared, no screen in v1.* Name and handle of people who chose to be found, by handle prefix, at least 3 characters, wildcards escaped, never yourself, never across a block, at most 20 | `authenticated` (checks 32, 33) |
| `handle_new_user()`, `lists_guard()`, `list_items_guard()`, `connections_cleanup()`, `lists_link_lifecycle()`, `blocks_cleanup()`, `blocks_lock()`, `reservations_guard()`, `list_shares_guard()`, `wish_audience_guard()` | Triggers | nobody directly (checks 2, 39, 42) |

---

## 3. The promises, guard by guard

### Nothing is seen by someone it was not shared with

| Way it could leak | Guard | Test |
|---|---|---|
| A new wish or list is visible before sharing | `share` defaults to `private`, `audience` to `lists`; the main list starts private. A wish added from the camera is written as `only_me` by the app, so a shared list does not show it before its form is saved | checks 1, 10; `src/test/rules/privateUntilSaved.test.tsx` (on mock data) |
| The app calls a shared wish private because an answer from before a write counts as fresh | Every mutation hook cancels the reads on their way before it reads again (`src/lib/readAgain.ts`) | `src/test/rules/staleRead.test.tsx`, `src/test/rules/invalidation.test.tsx` (on mock data) |
| A save goes on as the next person, and the photo lands in their folder | Each step of saving a new wish, and of uploading a photo, checks that the person who asked is still signed in, and stops otherwise | `src/test/rules/saveNewWish.test.tsx` (on mock data) |
| A wish for chosen people or "only me" shows through a shared list | `can_view_wish` looks at `audience` first; `people` and `only_me` ignore the lists | checks 12, 13 |
| The name of an unshared category ("Present for Bo") | `lists_select` uses `can_view_list`; the main list's sharing does not reveal categories | checks 11, 12 |
| That a visible wish sits in an unshared category | `list_items_select` needs both the list and the wish | checks 12, 14 |
| Who else was chosen | `list_shares` and `wish_audience` are readable by the owner only | check 15 |
| A photo of a hidden wish | `can_view_image` goes through `can_view_wish` | check 23 |
| A reservation reveals a hidden wish exists | `reservations_of()` follows `can_view_wish` for others' reservations; trying to reserve a hidden wish is refused before the unique key is checked | checks 18, 21 |
| A former contact keeps access ("all contacts" still set) | every path needs a current connection; cleanup removes their choices | checks 24, 25 |
| Sharing with a stranger | `list_shares` and `wish_audience` inserts need `is_connected` | check 15 |
| The names under "Opened by" or "Blocked" tell more than a name | `list_openers()` and `blocked_people()` answer the id and the name, never the birthday, to the list's owner and to the blocker only. Neither opens the profile | checks 36, 37; `src/lib/api/sharing.test.ts`, `src/test/screens/linkSharing.test.tsx`, `src/test/screens/blockedScreen.test.tsx` (on mock data) |
| A pasted link leads somewhere else | the text is untrusted: validated with zod, and only `wishingwell://invite/<code>` and `wishingwell://l/<code>` are taken, read by the same parser as a tapped link. Opening one accepts nothing: an invite still needs "Accept" | `src/lib/pastedLink.test.ts`, `src/test/screens/peopleScreen.test.tsx` (on mock data) |
| The app says a new contact sees nothing while something is already shared with them | after "Accept", "Nothing of yours is shared" is said only when every read behind it is fresh, and no list, opened link or chosen wish reaches them | `src/lib/audience.test.ts`, `src/test/screens/inviteScreen.test.tsx` (on mock data) |
| Someone becomes a contact while they think they declined | "Not now" is off while "Accept" is on its way, and a success that lands after the screen is left is told | `src/test/screens/inviteScreen.test.tsx` (on mock data) |
| My own invite is offered as someone else's | no "Accept" until my invites have been read, again after mount when an older read is held | `src/test/screens/inviteScreen.test.tsx` (on mock data) |
| A share sheet with one person's invite comes up after their log out | the session that pressed "Invite" is asked before it opens | `src/test/screens/peopleScreen.test.tsx` (on mock data) |
| Guessing a link | the code is 32 random hex characters, readable only by the owner | check 26 |
| A link that is passed on too far | the owner makes a new link, or stops sharing by link; everyone who came through the old one loses access, also someone opening it at that instant | checks 29, 30; races 1–6 |
| A removed contact keeps access through a link they had opened | `connections_cleanup` removes link access both ways. Someone who still has the link can open it again: a new link or a block shuts them out | check 35 |
| A link list shows wishes for chosen people or "only me" | the same `can_view_wish`; overrides win over a link too | check 27 |
| A link viewer sees the owner's other lists | access is per list; other lists keep their own `share` | check 27 |
| Being findable exposes the profile (birthday) or lists | `search_profiles` returns name and handle only; `can_see_profile` ignores `discoverable` | check 32 |
| Search used to list everyone | at least 3 characters, prefix only, `%` and `_` escaped, at most 20 hits, opt-in | check 32 |
| A message about one person's failed save or delete (it names the wish) reaches the next one | the toast lives inside `AuthProvider`, so it ends with the session, and what was started before has nowhere to say it (`src/contexts/NoticeContext.tsx`) | `src/test/rules/leftBeforeAnswered.test.tsx` (on mock data) |
| A signed-out person, or the next one to sign in, sees the last one's screens | the signed-in screens exist only for a signed-in person with a name (`src/components/RootStack.tsx`); sign-out, and a switch of person, clear the cache and drop a waiting link, a held photo and the uploads under way | `src/test/rules/signedOut.test.tsx`, `src/test/rules/logOut.test.tsx`, `src/test/rules/signOutPhoto.test.tsx`, `src/test/screens/onboardingScreen.test.tsx` (on mock data) |
| A link opened while signed out is acted on as the wrong person | it waits in memory only, is taken once by whoever signs in next, and is dropped on sign-out. An invite still needs "Accept" | `src/test/rules/linkWhileSignedOut.test.tsx`, `src/lib/afterSignIn.test.ts` (on mock data) |
| A photo Android held goes to whoever signs in next | it is taken only while the session the app started with is still on, asked when the photo arrives (`isStartSession` in `AuthContext`). A log out ends it, also when the same person signs in again | `src/test/rules/keptPhoto.test.tsx` (on mock data) |
| A new wish still being saved goes on after a log out | each step first asks whether the session Add was opened in is still on (`watchSession`); the same person signing in again does not resume it, so a wish may stay without its photo | `src/test/rules/saveNewWish.test.tsx` (on mock data) |
| The mock sign-in, which takes any code, reaches a family's phone | every mock request and session write refuses outside a development build | `src/test/rules/mockSignInGuard.test.tsx` |
| A blocked person still sees or reaches you | `is_blocked` in every visibility function, in search, invites and links; the block row is hidden from them | check 33 |
| The app goes on showing a blocked or removed person from its cache | after a "Block" or a "Remove contact" that is confirmed, what is held about the person is reset before it is read again: their profile, lists, wishes, list items and reservations, each of their wishes that was opened on its own, my contacts and my reservations (`src/lib/forgetPerson.ts`). After every try, also one whose answer was lost, everything is read again | `src/test/rules/block.test.tsx`, `src/test/rules/invalidation.test.tsx`, `src/test/screens/personScreen.test.tsx`, `src/test/screens/personWishScreen.test.tsx` (on mock data) |
| The screen of someone's wish shows one that is taken back, deleted or blocked away, or tells why | the wish comes only from `fetchWish`, which answers nothing for every such reason alike; then one text, no title and the same "Back", and no "gone" while it is being read again (`PersonWishScreen`). A copy read earlier stays on screen until the new answer is here, and stays with a note if there is none | `src/test/screens/personWishScreen.test.tsx` (on mock data) |
| The app tells the blocked person, or words a refusal so that a block shows | nothing is sent to them, and their screens use the same words as for anything that is gone; the question before "Block" is fixed text, with or without a reservation | `src/test/rules/block.test.tsx`, `src/test/screens/personScreen.test.tsx` (on mock data) |
| "Unblock" is taken to bring something back, or does | the question says nothing comes back, and nothing is written but the block row | `src/test/rules/block.test.tsx`, `src/test/screens/blockedScreen.test.tsx` (on mock data) |
| A link, an "Accept" or an "I'll buy it" crosses a block made at the same instant | the block and each of the three take `lock_pair` for the two and look again once they have it (`blocks_lock`, `open_list_link`, `accept_invite`, `reservations_guard`) | races 7–15 (`supabase/tests/race_test.sh`) |
| An "I'll buy it" or a choice of a person crosses the end of the contact: removed, blocked, or an account deleted | `reservations_guard`, `list_shares_guard` and `wish_audience_guard` hold the contact (`hold_contact`) until they are done. An end that comes later waits and then removes what they wrote; one that came first is waited for, and they look again | races 18–45 |
| The refusal of a reservation tells a blocked person about the block | `reservations_guard` refuses with the policy's own message, so a hidden wish reads like one that does not exist, which the policy itself refuses | check 38 |
| The refusal of a choice tells the owner that the person has blocked them | `list_shares_guard` and `wish_audience_guard` refuse with the policy's own message, the same as for someone who was never a contact | check 41 |

### The owner never learns a wish is reserved

**What the promise covers (decided 2026-12-25):** everything a person can do with their account, through the app and its API. SQL run straight against the database is outside it, as a signed-in person reaches the database only through the API.

| Way the owner could find out | Guard | Test |
|---|---|---|
| Read `reservations` | nobody reads the table. `reservations_of()` answers nothing about yourself, and `my_reservations()` only what you reserved, which is never your own wish — also for reservations made by someone who came by link | checks 19, 28, 46, 49 |
| Try to reserve (refused only if taken?) | insert is refused for the owner before the unique key is checked, also with `on conflict do nothing` | check 20 |
| Remove a reservation and see whether there was one | nobody removes from the table; `unreserve_wish()` removes only the caller's own and answers nothing either way | checks 20, 46, 49; race 46 |
| A column or count on `wishes` | there is none | schema review (`/wish-data-safety full`) |
| Selecting more of a row of one's own than its columns | `profiles`, `connections`, `wishes` and `lists` are granted by named columns (§ 2) | checks 44, 45; race 46 |
| A cached query in the app after switching accounts | query keys include the user id; a switch of person and a sign-out clear the cache and remount the screens | `src/test/rules/switchPerson.test.tsx`, `src/test/rules/logOut.test.tsx`, `src/test/rules/reservationSwitch.test.tsx` (log out and the developer screen, with a reservation's read or write landing late), `src/lib/queryKeys.test.ts` (on mock data); WISH-7 AC4 |
| The app reads reservations, or offers one, on the owner's own wish, reached by their own list link or own person address | Both addresses lead to the owner's own wishes (`src/app/person/[id].tsx`, `ListLinkScreen`), which read no reservations; `useReserveControls` offers no reserve control on a wish of the signed-in person | `src/test/screens/listLinkScreen.test.tsx`, `src/test/screens/personScreen.test.tsx` (on mock data) |
| The screen of someone's wish is opened on one's own wish | the wish is read first, and one's own goes to `/wish/[id]`; reservations are asked for only by the part that shows someone else's wish (`PersonWishScreen`) | `src/test/screens/personWishScreen.test.tsx` (on mock data) |
| Any screen of the owner's reads or asks differently when a wish is reserved | the owner's screens read no reservation on their own wishes, and no name of a holder is shown there | `src/test/rules/ownerSeesNothing.test.tsx` walks the owner's screens, sheets and questions, edits, shares and deletes, and compares what is shown, what is announced and every request with its arguments, with no wish, some and all reserved (on mock data) |
| Deleting a reserved wish warns, takes longer or reads differently | the same question, requests and result for every wish, and the same message if it fails; the reservation goes by cascade, unseen | `src/test/rules/deleteReserved.test.tsx` compares the words on screen and the requests (on mock data) |
| A push message or an email | none exist in v1 | — (rule 1 covers future ones) |

---

## 4. Flows across the database and Storage

There is no shared transaction between Postgres and Storage, and none across two requests. Each flow picks the order whose worst case is harmless.

| Flow | Order | Worst case |
|---|---|---|
| Add a photo to a wish (`usePhotoUploads`; the real upload is WISH-14) | wish row first, then upload, then `image_path`. The file's path is chosen before the upload, so a retry after a lost answer writes the same file | a wish without a photo (retry offered); or a file in the owner's folder that no wish points at, readable only by the owner (see the last rows) |
| Replace a photo | upload the new file, then update the row, and only then delete the old file. An upload overtaken by a newer pick before it writes its row writes nothing, and a photo found changed from another phone since this one set out is not written over (`src/test/screens/photos.test.tsx`, on mock data) | the old photo stays on the wish. The read before the write and the write are two requests, so another phone writing between them is written over, and its file is left |
| Removing a sent or replaced file (every case above and below) | first any write under way is waited for and the row read; what it points at stays, and if it cannot be read every file stays (`src/test/rules/photoSequences.test.tsx` tries 1500 seeded orders of picking, failing, lost answers, retrying, giving up and deleting; `src/test/rules/photoUploads.test.tsx`) | a leftover file. While the app stays open it is listed, and goes with the next photo of that wish that is saved. **Not covered:** a write that reaches the server after the phone has read the row, having given up waiting for its answer, could point the row at a removed file. The mock cannot do that; WISH-14 must |
| A wish deleted while its new photo uploads, or after it failed | the delete removes the files the app has sent for it (`WishActions`), also when the delete's answer is lost and the wish turns out to be gone, and an upload that finds the wish gone, here or from another phone, removes its own (`src/test/screens/photos.test.tsx`, `src/test/rules/saveNewWish.test.tsx`, on mock data) | the removal fails, the read after a lost answer fails too, or the wish was deleted on another phone after the upload had already failed: a file that no wish points at, readable only by the owner |
| A new photo given up after a failure ("Discard photo") | every file sent for the wish is deleted, except the one the row points at | the read or a delete fails: files stay |
| The app is closed, or the person logs out, while a photo is on its way or has failed | nothing more is written or deleted | a file that no wish points at, readable only by the owner; after a log out also a wish without its new photo |
| Delete an account (WISH-10) | folder first, then the Auth user | a half-deleted folder, and the account still there; running it again finishes |
| Save name and birthday, or take back what a failed save sent (`useSaveProfile`, `useUpdateProfile`) | one update of the caller's own row, with the changed fields only; after a failed save, a field put back is written only where a fresh read holds what was sent, and not once the session has changed (`src/test/screens/editProfileScreen.test.tsx`, on mock data) | the form says so and keeps what is typed; an answer lost after the write leaves the new value, which the next read shows |
| Reserve a wish, or undo (no Storage; `useReservations.ts`, `PersonScreen`, `PersonWishScreen`) | the write, then the reservations read again; the buttons are off until that read has succeeded, so what was just reserved on a screen is not offered there again (`src/test/rules/reservationPending.test.tsx`, `src/test/screens/personScreen.test.tsx`, on mock data). A refusal or failure is told by the screen that pressed, and after it is left by a toast that names the wish; the toast belongs to the session, so it never reaches the next person (`useReserveActions`, `src/test/rules/reservationAnswers.test.tsx`, `src/test/screens/personWishScreen.test.tsx`). One screen writes once for two presses on a wish. After `already_reserved` or a lost answer, what is taken is read before anything is said, so nobody is told that someone else got there first about their own reservation, and a write that was done is not called failed; that read is not made once the session has changed (`src/test/rules/reservationSwitch.test.tsx`) | the read fails: the buttons stay off, with "Try again" |

---

## 5. Decisions

- **What someone else takes back stays on an open screen until the next read.** The app asks anew when it comes to the front, when a screen is shown again and on a pull (`useReadOnForeground`, `useReadOnReturn`, `PullToRefresh`), and a read already on its way no longer counts (`readAnew`, `src/test/rules/readAnew.test.tsx`); nothing is pushed to the phone. A read that fails keeps what was read before, under a note. What a successful read shows to be gone is not shown, also when another read failed: a person who cannot be read is shown as nobody. "Lists opened by link" reads only the caller's own rows of `list_link_access` and the lists and profiles RLS lets through; "Block" and "Remove contact" drop it from the cache with the rest (`src/test/rules/comeBack.test.tsx`, `src/test/screens/peopleScreen.test.tsx`, on mock data). At log out the cache is cleared and nothing is left to read.

- **Private until shared.** New wishes follow their lists, and every list starts private, so nothing is visible until the owner shares.
- **A wish added from the camera is private until it is saved.** It is written as `only_me` as soon as there is a photo, and the first save of its form writes the title and `lists` in one update, once the form has said who will see it (and only while the wish is still `only_me`). Left unsaved, it stays `only_me`. An "Only me" the owner chose is not replaced. On this phone, after "Done" under "Who can see this?" the form writes no audience (`src/lib/chosenWishes.ts`, in memory, as the form does not outlive the app). Across phones, the writes of a new wish's photo and of its first "Save" each require that the wish has not been written to since this phone's last write (`updated_at`, set by the trigger `wishes_touch` on every update and not writable by a client), and "Done" on "Only me" writes also when it was "Only me" already, so it leaves that trace. "Save" does not wait for the photo's write: refused because of that write, it is made again on what the write left (`useSaveWish`). Refused at the photo: the photo is written anyway and the form writes no audience. Refused at "Save": the form says that the wish has changed, and the next "Save" writes the rest and no audience. So any write to the wish made elsewhere before this phone's "Save", a new name too, leaves it private, and so does a photo write of this phone whose answer was lost. What leaves no trace is people chosen elsewhere without the choice itself being saved (that save still on its way, or failed half way): "Save" then shares with the lists, and a save still on its way is refused at its last write. Those who can read the wish can read `updated_at`; an "Only me" write leaves nobody but the owner, and nothing about a reservation writes to `wishes`. "Save" looks at the wish only: who its lists are shared with is as the form last read it, and a list shared more widely elsewhere since then counts (`src/test/rules/privateUntilSaved.test.tsx`, `src/test/rules/twoPhones.test.tsx`, `src/test/rules/twoPhonesWhileReading.test.tsx`, on mock data).
- **The wish's own choice wins, both ways.** `people` shows a wish to exactly the chosen contacts, whatever the lists say; `only_me` hides it from everyone. Chosen by the first users for the intimate-gift case.
- **One reservation per wish** (`wish_id` is the primary key). Simple and enough for gifts.
- **Everything between two people goes when they stop being contacts** (`connections_cleanup`), and every path also checks the connection, so a missed row can never leak (check 25).
- **Taking back a share keeps reservations.** A reservation by someone who no longer sees the wish stays and comes back if the wish is shared again. Meanwhile the app does not show it to them, as the wish cannot be read; the row is still theirs to read and undo. Chosen over deleting it because the change may be a mistake that is undone.
- **No email in `profiles`.** Others see a chosen name only.
- **A name is never an email address, checked by the app only.** Onboarding, "Edit profile" and `updateProfile` refuse a name that shows nothing or has an address in it (`src/lib/profileForm.ts`; `src/lib/api/guards.test.ts`, `src/test/screens/onboardingScreen.test.tsx`, `src/test/screens/editProfileScreen.test.tsx`, on mock data). The database takes any text of at most 60 characters: it would be the person's own request giving away their own address.
- **A link needs an account.** Opening a link signs you in first and records that you opened it, so the owner can see who came and a new link can shut them out. A web page without an account is a later idea.
- **Whoever sees a list sees its owner's profile, birthday included.** Fine for contacts and for a link the owner sent. For public lists (prepared, no screen in v1) the birthday may need its own setting; decide before public lists get a screen.
- **Being findable opens nothing.** It only makes name and handle show up in search. Whether a found person can then send an invite is decided with the search screen.
- **A photo Android held remembers where it was going.** Before the camera or the gallery opens, the app writes the signed-in person's id and the category or wish id to the phone, and clears it when the picker answers. A held photo of another person is dropped. It may be in Android's backup like the settings; it holds ids only.
- **Language and theme may be in Android's backup.** `allowBackup` is on, and these two settings are harmless and welcome on a new phone. The session WISH-6 stores is a separate decision (`TICKETS.md`).
- **Two requests at once** are ordered by a lock on the pair of people, not by the client: neither sees the other's uncommitted rows. It rests on READ COMMITTED, which the API runs in. Reserving and choosing a person also hold the connection's row, which whatever ends a contact must delete. The order is the pair's lock, the profiles, the connection. `supabase/tests/race_test.sh` runs both orders of each pair with two sessions.
- **Names under "Opened by" and "Blocked" are the current ones**, read past the closed profile.
- **A block is silent and one-way to lift.** The blocked person is not told; lifting a block does not bring back the contact, link access or reservations.

## 6. Human steps

| Step | Who | Guard |
|---|---|---|
| Applying a migration to the project | developer, after `--dry-run` | the column grants rule in § 2; `CLAUDE.md` § Workflow; `.claude/settings.json` refuses remote commands for Claude |
| Setting Edge Function secrets (AI keys) | developer | never in the repo; `.env.example` lists none |
| EAS builds and updates that reach phones | developer | `.claude/settings.json` refuses `eas` for Claude |
| Merging a PR into `main` | developer, with **Squash and merge** | branch protection on `main`: a PR, the four CI jobs (`RLS tests` included) green on an up-to-date branch, also for admins; proven red in run 45352302606 (WISH-2) |

## 7. Known gaps

- A statement that writes several rows at once can, at the same instant as another one, end in a deadlock error: two saves that choose the same several people in different orders, or one that chooses several while the same person deletes several contacts in one request from another device. One of the two is undone whole and nothing is left behind. The app writes chosen people and removes contacts one at a time.

**Second layers no test can separate.** The `is_blocked` checks in `can_view_wish` and `can_see_profile` survived being removed: a block already ends the contact and link access, and `can_view_list` refuses across a block, so every other path is shut too. They stay as a second layer in case a later path (for example a public wish) skips the list. Any new path that does not go through `can_view_list` needs its own block test.

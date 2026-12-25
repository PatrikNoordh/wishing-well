# Architecture

## The parts

```mermaid
flowchart LR
  subgraph Phone["Phone (Expo app)"]
    UI[Screens<br/>src/app, src/components]
    Hooks[TanStack Query hooks<br/>src/hooks]
    API[Data layer<br/>src/lib/api]
    UI --> Hooks --> API
  end

  subgraph Supabase["Supabase (EU, Stockholm)"]
    Auth[Auth<br/>email code]
    DB[(Postgres<br/>RLS on every table)]
    Storage[(Storage<br/>wish-images, private)]
    Fn[Edge Functions<br/>Deno]
  end

  API -- "as the signed-in user (JWT)" --> Auth
  API -- "as the signed-in user (JWT)" --> DB
  API -- "signed URLs" --> Storage
  API -- "caller's JWT" --> Fn
  Fn --> DB
  Fn --> Storage
  Fn -- "epic 5" --> AI[AI provider<br/>behind one interface]
  Fn -- "epic 4–5, SSRF-safe fetch" --> Shops[Shop pages]
```

- The app talks to Supabase **as the signed-in person**. What they may see and change is decided by RLS in Postgres, never by the app.
- Edge Functions exist for what the app cannot or must not do itself: deleting an account (service role, WISH-10), fetching a shop page (WISH-18), calling an AI provider with a secret key (WISH-22, WISH-23).
- The AI provider sits behind one interface (`supabase/functions/_shared/ai/`), chosen by secrets, so it can be swapped and compared (`docs/decisions/0003-ai-provider.md`).

## Folders

```
src/
  app/                   Expo Router routes. A file's path is the address in links
    (tabs)/              The four tabs: Wishes, People, Reserved, Me
  components/            AppProviders, RootStack and States (loading, empty, error)
    <feature>/           Screen parts, one component per file:
                         categories, developer, me, onboarding, people, profile (the fields
                         onboarding and "Edit profile" share), reserved, signIn, wishes
    ui/                  Building blocks that follow the theme and the design system
  contexts/              AuthContext: who is signed in. NoticeContext: a message over any screen.
                         PhotoUploadsContext: the photos on their way
  hooks/                 TanStack Query hooks and other shared hooks
  lib/                   Logic without UI
    api/                 Data functions, one file per table or function
      mock/              The made-up data and its rules, used until Supabase is connected
    i18n/                i18next setup and the choice of language
    constants.ts         Named constants and limits
    queryKeys.ts         Every query key, each with the user's id
    queryClient.ts       The TanStack Query client
    readAgain.ts         What is read again after a change
    afterSignIn.ts       Where to go once someone is signed in
    audience.ts          Who sees a wish or a list, worked out for the labels
    categoryName.ts      Which names a category can have
    wishForm.ts          What is typed in a wish's form, and what is written from it
    preparePhoto.ts      Makes a photo smaller and drops its location
    cameraTarget.ts      What a photo was being picked for, if Android closes the app
    recoveredPhoto.ts    The photo Android kept after closing the app
    settings.ts          The theme and language the phone remembers
    bought.ts            What I have marked "Bought", per person, on the phone only
    routeParams.ts       Validates what a route is given
    birthday.ts, format.ts, initials.ts, typedCode.ts
                         Small helpers for text and input
  locales/               en.json, sv.json and the Swedish system texts (native/)
  test/                  Tests that walk through the app
    screens/             One file per screen
    rules/               Privacy, sessions and old data, across screens
    helpers/             Jest setup and what the tests share
    appStart.test.tsx    How the app starts. It and appConfig.test.ts lie directly in test/
    appConfig.test.ts    The permissions app.json asks for
  theme/                 Colours (light/dark), spacing, radii, sizes, shadows, type, icons
assets/                  App icon and splash pictures
scripts/                 check-english.sh
supabase/
  migrations/            Schema, RLS, grants
  tests/                 local_stub.sql, rls_test.sql, race_test.sh (two sessions at once), run_local.sh
docs/                    Requirements, UI spec, decisions, data safety, AI eval, journal
```

Other tests lie next to the code they test, as `*.test.ts(x)`.

Not there yet: `src/lib/supabase/` (client and generated types, when Supabase is connected), `supabase/functions/<name>/` (`index.ts`, `handler.ts`, `handler.test.ts`) with `_shared/` (CORS, the link reader, the AI layer), and `eval/` (AI evaluation cases and product photos, epic 5).

## Where do I find…

| Looking for | Look in |
|---|---|
| A screen | `src/app/` for its address, `src/components/<feature>/<Name>Screen.tsx` for what it shows |
| A button, field, card, sheet or toast | `src/components/ui/` |
| A wish in a grid or list | `components/wishes/MyWishCard.tsx` (mine), `components/people/PersonWishCard.tsx` (someone's), `components/reserved/ReservedWishCard.tsx` (what I am buying) |
| Loading, empty and error states | `src/components/States.tsx` |
| What a screen reads or writes | `src/hooks/`, then `src/lib/api/` |
| Who sees what, on the made-up data | `src/lib/api/mock/rules.ts` and `triggers.ts`; in the database `supabase/migrations/` |
| The made-up people and their wishes | `src/lib/api/mock/seed.ts` |
| Signing in and out | `src/contexts/AuthContext.tsx`, `src/components/signIn/`, `src/components/onboarding/` |
| My name and birthday | `src/components/profile/`, `src/lib/profileForm.ts`, `src/components/me/EditProfileScreen.tsx`, `src/hooks/useProfile.ts` |
| Links opened from outside the app | `src/app/+native-intent.ts`, `src/lib/afterSignIn.ts`, `src/hooks/useAfterSignIn.ts` |
| Changing or deleting a wish | `src/components/wishes/EditWishScreen.tsx`, `WishFields.tsx`, `WishActions.tsx`, `src/hooks/useWishes.ts` |
| Categories and what is in them | `src/components/categories/`, `src/hooks/useLists.ts`, `useListItems.ts` |
| Sharing "All" or a category, and the first-time hint | `src/components/sharing/`, `src/hooks/useShareList.ts`, `src/lib/sharing.ts` (the order of the writes) |
| "Who can see this?" on one wish | `src/components/sharing/WishShareSheet.tsx`, `src/hooks/useShareWish.ts`, `src/lib/wishChoice.ts` (what a choice comes to and the order of the writes) |
| Who sees my wishes and lists, in words | `src/hooks/useMyAudiences.ts`, `src/lib/audience.ts`, `components/wishes/useAudienceText.ts` |
| Adding a wish and its photo | `src/components/wishes/AddWishScreen.tsx`, `src/hooks/useSaveNewWish.ts`, `src/lib/preparePhoto.ts` |
| Uploading, retrying and changing a photo | `src/hooks/usePhotoUploads.ts`, `src/contexts/PhotoUploadsContext.tsx` (uploads under way), `components/wishes/PhotoControls.tsx` |
| A UI text | `src/locales/en.json`, then `sv.json` |
| A colour, size or font | `src/theme/` |
| A limit or delay | `src/lib/constants.ts` |
| The tests of a screen | `src/test/screens/<name>Screen.test.tsx` |
| The tests of a promise (private, signed out, old data) | `src/test/rules/`, and `docs/data-safety.md` for which one |

## Main flows

### Add a wish with the camera (epics 2 and 5)

```mermaid
sequenceDiagram
  actor U as Owner
  participant App
  participant DB as Postgres
  participant St as Storage
  participant Fn as Edge Functions
  U->>App: Add → photo
  App->>App: resize and re-encode (no EXIF, no location)
  App->>DB: insert wish (title "New wish", list)
  App->>St: upload <owner>/<uuid>.jpg
  App->>DB: update wish.image_path
  Note over App: The wish is saved. The user can leave.
  App->>Fn: identify-product(image_path)   [epic 5]
  Fn->>St: read photo as the caller
  Fn-->>App: name, brand, search phrase, confidence
  App->>Fn: find-offers(search phrase)
  Fn->>Fn: AI web search → candidate pages
  Fn->>Fn: read each page's own price (link reader)
  Fn-->>App: offers, cheapest first
  App->>U: "Is this right?" → accept or edit
```

### Reserve a wish (epic 3)

```mermaid
sequenceDiagram
  actor F as Friend
  actor O as Owner
  participant DB as Postgres (RLS)
  F->>DB: insert reservation(wish_id)
  Note over DB: allowed: F can see the wish and does not own it
  F->>DB: reservations_of(owner), my_reservations()
  DB-->>F: what F may see
  O->>DB: reservations_of(O), my_reservations()
  DB-->>O: nothing — never for your own wishes
  O->>DB: try to reserve own wish
  DB-->>O: refused, whether or not it is reserved
```

The `reservations` table is only ever added to by the app. It is read through two functions and "Undo" is `unreserve_wish()`, which removes only the caller's own. Each looks up only what the caller may already know about. What each may answer is in `docs/data-safety.md` § 2.

### Invite (epic 1)

The inviter creates an invite (random code, 7 days) and shares `wishingwell://invite/<code>`. The invited person opens it, sees `preview_invite()` and accepts with `accept_invite()`, which makes the two contacts (once per pair) and marks the invite used. Nothing is shared by connecting: the owner shares lists and wishes afterwards.

### A list shared by link (epic 2)

The owner sets a list to "Anyone with the link"; the database makes the code (`list_links`, owner-only). The owner shares `wishingwell://l/<code>`. Whoever opens it signs in, and `open_list_link()` records them in `list_link_access` and returns the list. From then on `can_view_list` lets them see that list, and RLS does the rest as for a contact. "New link" (`regenerate_list_link()`) or leaving "Anyone with the link" deletes the old code and every recorded opening.

### Block (epic 1)

Inserting a row in `blocks` runs `blocks_cleanup` in the same transaction: the contact goes (and with it `connections_cleanup`), link access both ways, reservations both ways. `is_blocked()` is checked in every visibility function, in search, invites and links. A block first takes a lock on the two people, which opening a link, accepting an invite and reserving take too, so none of them slips past a block made at the same instant.

## Where the rules live

| Rule | Where | Proof |
|---|---|---|
| Who sees which list, wish, photo, reservation | `can_view_list` and `can_view_wish`, used by every RLS policy and by `reservations_of()` (`docs/decisions/0007-sharing-model.md`, `0009-links-blocks-and-search.md`) | `supabase/tests/rls_test.sql` |
| Who sees a profile | `can_see_profile`; being findable opens nothing | `rls_test.sql` checks 27, 32, 33 |
| Who owns a row | Triggers and column grants | `rls_test.sql` checks 16, 17, 22 |
| No secrets in the app | `EXPO_PUBLIC_*` only; secrets in Supabase and EAS | `/wish-review-pr` |
| `app.json` and the config plugins ask for no permission the app does not use | `app.json` (`blockedPermissions`, the `expo-image-picker` options) | `src/test/appConfig.test.ts`. A permission in a package's own Android manifest is not seen by it: check it when adding the package |
| Photos carry no location | Re-encoding on the phone | WISH-35 manual check |
| Prices are real | Read from the shop page | WISH-23 tests, `docs/ai-eval.md` |

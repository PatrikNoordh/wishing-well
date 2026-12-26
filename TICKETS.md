# Wishing Well — tickets

Ordered by epic. Each epic ends with a **checkpoint**: run `/wish-epic-review`, test the app on the developer's own Android phone and in the emulator as owner, a contact who sees it and a contact who does not, and install the result on the family's phones before starting the next epic.

Ticket IDs are `WISH-<N>`, numbered in the order they are planned. This file is the plan. The live tickets are GitHub issues, imported from this file with `/wish-create-ticket import`. New tickets are created with `/wish-create-ticket`.

The schema for epics 1–3 (`supabase/migrations/20261116000000_init.sql`) and its RLS tests were written and run against Postgres 16 before epic 0, with the plan. Epics 4–5 add their own migrations.

---

## Epic 0 — Foundation

An app that runs on an Android phone with mock data, every screen in place, and the tooling that keeps quality up from the first PR.

### WISH-1 · chore · Expo app with TypeScript, Expo Router and the project tooling

**Context**
The base everything else stands on. A development build, not Expo Go, because the app will use native modules for the camera, image handling and sharing.

**Acceptance Criteria**
- [ ] AC1: Expo app on the latest stable SDK (58 when planned) created with the default TypeScript template, Expo Router with routes in `src/app/`, TypeScript `strict`
- [ ] AC2: `app.json`: name "Wishing Well", slug `wishing-well`, scheme `wishingwell`, Android package and iOS bundle identifier `se.noordh.wishingwell` (decided in `docs/decisions/0011-name-and-slogan.md`; it can never change once the app is published), and the camera and photo-library permission texts, written in English and translated to Swedish through Expo's `locales` setting (its Swedish file joins the allowlist in `scripts/check-english.sh`)
- [ ] AC3: `expo-dev-client` added; `eas.json` with profiles `development` (internal, dev client), `preview` (internal, Android APK) and `production`. The developer runs the first `eas build --profile development --platform android` and installs it on their phone (manual step; Claude prints the command)
- [ ] AC4: ESLint with the Expo config and Prettier. `npm run lint` has no errors
- [ ] AC5: Jest with `jest-expo` and React Native Testing Library. One test renders the start screen. `npm test` passes
- [ ] AC6: `npm run build` runs `expo export` for Android and iOS and passes, so CI catches bundling errors without a native build
- [ ] AC7: Folders as in `CLAUDE.md` § Code structure: `src/app/`, `src/components/`, `src/components/ui/`, `src/hooks/`, `src/lib/`, `src/lib/api/`, `src/theme/`, `src/locales/`
- [ ] AC8: `.env.example` with `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`; `.env*.local` ignored
- [ ] AC9: `README.md` § Run locally filled in: install, start Metro, install the development build on the phone and in the emulator
- [ ] AC10: An Android emulator (Android Studio) set up with a small screen (360 dp wide) next to the developer's own phone, and the development build running in both. If a Mac is at hand: an `eas.json` profile with `ios.simulator: true` for the iOS Simulator, which needs no Apple Developer account

**Scope Boundary**
In scope: the empty app, tooling, build profiles.
Out of scope: screens, Supabase.

### WISH-2 · chore · CI green on the first pull request

**Context**
`.github/workflows/ci.yml` is in the repo from the plan commit. Its `app` and `functions` jobs wait until there is an app and a function to check. The `language` job runs from the start. This ticket makes sure all four jobs really run and fail when they should.

**Acceptance Criteria**
- [ ] AC1: The `app` job runs `npm ci`, `npm run lint`, `npx tsc --noEmit`, `npm test` and `npm run build` on every pull request and is green
- [ ] AC2: The `rls` job runs the stand-in, every migration and `rls_test.sql` (34 checks) and is green
- [ ] AC3: Proven to fail: a throwaway commit that breaks one RLS check and one lint rule makes the jobs red, then is reverted (noted in the PR, not merged)
- [ ] AC4: Branch protection on `main`: PRs only, CI must pass (manual step in GitHub settings)

**Scope Boundary**
Out of scope: end-to-end tests (epic 7).

### WISH-3 · feat · Swedish and English, and the theme

**Context**
Text, colours and sizes get one home before there are screens, so nothing is ever hardcoded (`CLAUDE.md` § No hardcoded values). Doing it now costs one ticket; doing it later means finding every value twice.

**Acceptance Criteria**
- [ ] AC1: `i18next`, `react-i18next` and `expo-localization` added (approved by this ticket). `src/locales/en.json` is the source language every string is written in first, `sv.json` its translation (`CLAUDE.md` § Language). The phone's language picks the locale; Swedish is the default and `en` the fallback
- [ ] AC2: Translation keys are typed, so a missing or misspelled key fails `npx tsc --noEmit`
- [ ] AC3: Counts use i18next plurals, never manual if/else. Dates, prices and currencies are formatted with `Intl` through one shared helper
- [ ] AC4: A test checks that `sv` and `en` have exactly the same keys and no empty values
- [ ] AC5: `app.name` is "Wishing Well" in both locales; `app.slogan` is "Ooh, I want one of those!" in `en.json`, with its Swedish translation in `sv.json`
- [ ] AC6: `lucide-react-native` and `react-native-svg` added for icons (approved by this ticket, `docs/decisions/0012-tabs-and-icons.md`); icons are 24 grid, 2 px stroke, colour from the theme
- [ ] AC7: `src/theme/` built from the design system's `tokens.json` (the design system artifact (https://claude.ai/artifact/FM4zenrV1VAiiQ1M81sn1o), `docs/decisions/0010-look-and-pictures.md`): colours for light and dark mode (following the system setting), spacing, radii, shadows and type scale, with contrast checked for text on every background
- [ ] AC8: The light background gradient (`expo-linear-gradient`) and the fonts Inter and Nunito (`@expo-google-fonts/inter`, `@expo-google-fonts/nunito`), all approved by this ticket
- [ ] AC9: `src/lib/constants.ts` exists and holds the first constants (image size, text limits matching the database checks)

**Scope Boundary**
Out of scope: translating user data, more languages.

### WISH-4 · feat · Design system: the building blocks

**Context**
A small set of components that every screen uses, so the app looks and behaves like one thing. Accessibility is built into the blocks, so screens get it for free.

**Acceptance Criteria**
- [ ] AC1: In `src/components/ui/`: `Screen`, `Button` (primary, secondary, destructive, with loading), `IconButton`, `TextField` (label, error, character count), `Card`, `ListRow`, `Chip`, `Avatar` (initials), `Sheet` (bottom sheet), `Toast`
- [ ] AC2: `src/components/States.tsx`: `Loading`, `Empty` (illustration slot, text, action) and `ErrorState` (text, retry)
- [ ] AC3: Every control has an accessibility label and role, touch targets are at least 48 dp, and text scales with the system font size without clipping
- [ ] AC4: A hidden developer screen shows every block in light and dark mode
- [ ] AC5: Component tests for `Button`, `TextField` and `States`
- [ ] AC6: `TabBar`: four tabs (Wishes, People, Reserved, Me) around the round accent camera button in the middle (`docs/decisions/0012-tabs-and-icons.md`, the design system's TabBar)

**Scope Boundary**
Out of scope: screens.

### WISH-5 · feat · Mock data and the four people

**Context**
The whole app first, with typed mock data behind `src/lib/api/`, so the flows can be tried on a phone and in front of the family before any backend exists. Epics 1–3 then replace the mock data ticket by ticket without touching the screens. This ticket is the data and the people. The screens were split out so each part can be reviewed.

**Acceptance Criteria**
- [ ] AC2: Typed data functions in `src/lib/api/` (one file per table) backed by an in-memory mock store, wrapped in TanStack Query hooks in `src/hooks/`. Screens only use hooks
- [ ] AC3: The mock store has four people (the owner, two contacts with different shares, and a stranger) and a switcher in the developer screen to view the app as each of them. Each sees exactly what the sharing model allows; as the owner, reservations are never shown

Moved: AC1 (every screen) and AC5 (360 dp, dark mode, large fonts) to WISH-30, WISH-31 and WISH-32, AC4 (two taps to the camera) to WISH-30, and the epic's checkpoint to WISH-32.

**Scope Boundary**
In scope: the mock data, the data functions, the hooks and the switcher.
Out of scope: screens, Supabase, the real camera upload, AI.

### WISH-29 · chore · Add the frontend's packages in one build

Tracked in #33.

### WISH-30 · feat · My wishes and Add, on mock data

Tracked in #34.

### WISH-31 · feat · People and Reserved, on mock data

Tracked in #35.

### WISH-32 · feat · Sign-in, onboarding and Me, on mock data

Tracked in #36.

**Checkpoint:** the app runs on the developer's Android phone as a development build with mock data in Swedish and English, and CI is green. Show it to the partner and write down what they say in `docs/journal.md`.

---

## Epic 1 — Accounts and people

### WISH-6 · feat · Supabase project, schema and RLS

**Context**
All security rests on this. Above all: nothing is seen by someone it was not shared with, and the owner never sees a reservation.

**Acceptance Criteria**
- [ ] AC1: Supabase project created in the EU (Stockholm), because the app holds personal data
- [ ] AC2: every migration in `supabase/migrations/` applied to the project, in order (`20261116000000_init.sql` and the ones from WISH-39, WISH-44 and WISH-45), and never without the one from WISH-45
- [ ] AC3: `supabase/tests/rls_test.sql` run in the SQL Editor: every check prints `OK`
- [ ] AC4: `@supabase/supabase-js` added, client in `src/lib/supabase/client.ts` reading `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`, session stored as in Supabase's Expo guide
- [ ] AC5: Types generated into `src/lib/supabase/types.ts`
- [ ] AC6: Database errors (the codes in `docs/error-codes.md`) map to translated messages through one helper, with a test
- [ ] AC8: With the real project, signed in as the owner and through the API: a reserved and a free wish give the same answers, counts and headers, and query plans are not served

Moved: AC7 (names for "Opened by") to WISH-39.

**Scope Boundary**
Out of scope: screens.

### WISH-7 · feat · Sign in with an email code

**Acceptance Criteria**
- [ ] AC1: The mock in `AuthContext` is replaced by Supabase Auth with a one-time email code (no password, no magic link, so it works inside the app without deep links)
- [ ] AC2: Code entry handles wrong, expired and resent codes with translated errors
- [ ] AC3: Signed-out people only reach sign-in; signed-in people never see it
- [ ] AC4: Sign-out clears the whole query cache (`CLAUDE.md` § How data access works)
- [ ] AC5: The session survives an app restart

### WISH-8 · feat · Profile and onboarding

**Acceptance Criteria**
- [ ] AC1: First sign-in asks for a display name (required) and a birthday (optional, year optional in the UI)
- [ ] AC2: Settings can change both
- [ ] AC3: The name is never the email address

Closes on mock data; the real database comes with WISH-43.

### WISH-9 · feat · Invite contacts

**Context**
Being contacts is the only way anything can be shared, but connecting shares nothing by itself (`docs/decisions/0007-sharing-model.md`). Accepting goes through `accept_invite()` only.

**Acceptance Criteria**
- [ ] AC1: "Invite" creates an invite and opens the phone's share sheet with a link `wishingwell://invite/<code>` and a short, friendly text
- [ ] AC2: Opening the link signs in if needed, shows `preview_invite()` ("Anna wants to add you as a contact.") and lets the person accept or decline
- [ ] AC3: Every error code from `accept_invite()` has a clear translated message
- [ ] AC4: People lists my contacts and open invites (with revoke), and lets me end a contact after a confirmation that says what goes with it: their access to everything I shared, and reservations between us
- [ ] AC5: After connecting, the app says plainly that nothing is shared yet and offers to share "All" or a category
- [ ] AC8: A field in the app takes a pasted invite or list link and opens it, for chat apps that do not make the link tappable

Moved: AC6 (manual test with two accounts) to WISH-43, AC7 (block) to WISH-40. Closes on mock data; the real database comes with WISH-43.

**Scope Boundary**
Out of scope: blocking (WISH-40), reporting someone, groups of contacts ("Family"), an https link that opens a web page when the app is not installed.

### WISH-39 · fix · Links, blocks and removed contacts in the database

Tracked in #60.

### WISH-44 · fix · Close the last two races in the database

**Context**
Found in WISH-39 and proven with two sessions at once. Both leave a row behind that the other person's action should have removed.

**Acceptance Criteria**
- [x] AC1: "I'll buy it" at the instant a contact is removed leaves no reservation, unless the person can still see the wish another way, such as through a list link they open again
- [x] AC2: Choosing a person for a list or a wish at the instant one of the two blocks the other, or ends the contact, leaves no choice behind, so nothing counts again if they become contacts later
- [x] AC3: A new migration with matching checks in `supabase/tests/rls_test.sql`, and race cases in `supabase/tests/race_test.sh` that fail without the fix. No refusal tells anyone about a block or a reservation
- [x] AC4: `docs/data-safety.md` says what holds now, and the two lines under "Found while building" are ticked
- [x] AC5: The app reads the tables a reservation reaches by named columns only, never the whole table

**Scope Boundary**
Out of scope: screens, and applying the migration to a project (WISH-6).

### WISH-45 · fix · Read reservations through functions only

**Context**
Reservations carry the promise the app makes: the owner of a wish never learns that it is reserved. The app reads and undoes them straight from the table today. Going through functions leaves less to rely on.

**Acceptance Criteria**
- [x] AC1: A signed-in person cannot read or delete rows in `reservations` directly. The reservations on someone's wishes, my own reservations and "Undo" go through database functions, which answer exactly what the policies allowed before
- [x] AC2: The owner gets the same answer from every function, and the same refusal when trying to reserve, whether a wish is reserved or not
- [x] AC3: `lists` is read by named columns only, as the tables in WISH-44 are
- [x] AC4: A new migration with matching checks in `supabase/tests/rls_test.sql`, seen to fail without it
- [x] AC5: The mock in `src/lib/api/` has the names and shapes of the functions, so connecting the database changes no screen
- [x] AC6: `docs/data-safety.md` and `docs/architecture.md` say how reservations are read

**Scope Boundary**
Out of scope: screens (WISH-16, WISH-17), and applying the migration to a project (WISH-6).

### WISH-40 · feat · Block someone

Tracked in #61.

### WISH-10 · feat · Delete my account

**Context**
Both app stores require it, and it is the right thing to do.

**Acceptance Criteria**
- [ ] AC1: Edge Function `delete-account`: checks the caller, deletes the caller's folder in `wish-images`, then the Auth user with the service role (the one privileged action). Everything else goes by cascade (`rls_test.sql` check 34)
- [ ] AC2: If the photo delete fails, the account is not deleted and the error is returned; running it again finishes the job
- [ ] AC3: Settings → "Delete my account" with a confirmation that says what disappears
- [ ] AC4: Deno tests for the handler: not signed in, photo delete fails, success
- [ ] AC5: `docs/data-safety.md` § delete chains updated

**Checkpoint:** two real accounts, on the phone and in the emulator, are contacts, and a test account has been deleted cleanly.

---

## Epic 2 — Wishes, categories and sharing

The sharing model in `docs/decisions/0007-sharing-model.md`, built in the order the owner meets it.

### WISH-11 · feat · Wishes in "All"

**Acceptance Criteria**
- [ ] AC1: "All" shows every wish of mine, newest first, as cards with photo, title, price and shop
- [ ] AC2: Create, edit and delete wishes with title (required), link, price, currency (SEK default), shop and note, with the same limits as the database
- [ ] AC3: "Open in shop" opens the link in the browser

Moved: AC4 (the first-time hint) to WISH-13, because the hint shows how to share. Closes on mock data; the real database comes with WISH-36.

### WISH-12 · feat · Categories

**Acceptance Criteria**
- [ ] AC1: Create, rename and delete categories. Suggestions on first use: Christmas, Birthday, Home decor, Kitchen, Garden
- [ ] AC2: A wish can be put in several categories, from the wish and from the category
- [ ] AC3: Category chips above "All" filter the list; the long list stays fast (virtualised) with hundreds of wishes
- [ ] AC4: Deleting a category asks for confirmation and says that its wishes stay in "All"

Closes on mock data; the real database comes with WISH-36.

### WISH-13 · feat · Sharing lists

**Context**
Like sharing in Google Docs, and the heart of the app's privacy. Security rule 7. Split so each part can be reviewed: a wish's own choice is WISH-33, sharing by link is WISH-34.

**Acceptance Criteria**
- [ ] AC1: "Share" on "All" and on each category: "Only me" (default), "All my contacts" (one tap), "Chosen people" (checkboxes for my contacts)
- [ ] AC4: Counts shown to others are computed only from what they can see
- [ ] AC8: New wishes are private: a first-time hint says so and shows how to share (from WISH-11 AC4)
- [ ] AC9: Who sees my wishes is read in one go, not once per wish with chosen people

Moved: AC2 and AC3 (a wish's own choice, the glass label) to WISH-33, AC6 (link) to WISH-34, AC5 and AC7 (two real accounts) to WISH-36. Closes on mock data.

### WISH-33 · feat · Who can see this?

Tracked in #47.

### WISH-34 · feat · Share a list by link

Tracked in #48.

### WISH-35 · feat · Photos on the phone

Tracked in #49.

### WISH-37 · refactor · Clear names and folders

Tracked in #37.

### WISH-38 · fix · Fix what the bug hunt found

Tracked in #59.

### WISH-36 · feat · My wishes on Supabase

Tracked in #50.

From WISH-34: give writes a time limit. A "Done" on a wish's sharing and an edit of the same wish take turns, so a first one that is never answered holds the second, which is not sent and is lost if the app is closed (`wishWriteScope`, `docs/data-safety.md` Two phones). Likewise, while "New link" is unanswered every choice in the "Share" sheet is off, so the link cannot be stopped meanwhile.

### WISH-14 · feat · Photos

**Context**
The camera is the heart of the app: two taps from start to photo. What can be tried without a server is WISH-35; this is the real storage behind it.

**Acceptance Criteria**
- [ ] AC3: Uploaded to `wish-images/<owner_id>/<uuid>.jpg`; the wish is saved first and shows the photo as "Uploading…" until done; a failed upload can be retried
- [ ] AC4: Photos are shown through signed URLs that are refreshed when they expire, with a placeholder while loading
- [ ] AC5: Deleting a wish or changing its photo deletes the old file (photo first, then the row, so a failure never leaves a row pointing at nothing)
- [ ] AC7: A photo whose address fails says so, with "Try again", and never looks like a wish without a photo

Moved: AC1, AC2 and AC6, and the screen part of AC3 and AC5, to WISH-35.

**Checkpoint:** the owner adds wishes with photos and categories on the phone, shares one category and overrides one wish; a contact in the emulator sees exactly that and nothing else.

---

## Epic 3 — Contacts' wishes and reservations

### WISH-15 · feat · A contact's wishes

**Acceptance Criteria**
- [ ] AC1: People → a person → "All I can see" and the categories shared with me, read-only, as RLS allows. Nothing hints at what I cannot see
- [ ] AC2: Birthday shown with "Birthday in 12 days" when known
- [ ] AC3: Pull to refresh, and the screen handles losing access while open (a share taken back, a contact ended, a new link, a block)
- [ ] AC4: Opening a list link (`wishingwell://l/<code>`) signs in if needed, calls `open_list_link()` and shows that list in the same screen, with reserving. `link_not_found` shows one message for every reason. Lists opened by link stay reachable from People under the owner's name

Closes on mock data; the real database comes with WISH-43.

### WISH-41 · feat · Open someone's wish

Tracked in #62.

### WISH-16 · feat · Reserve and unreserve

**Context**
The promise of the app: no duplicate gifts, and no spoiled surprises. Security rule 1.

**Acceptance Criteria**
- [ ] AC1: On someone else's wish: "I'll buy it" reserves it, "Undo" removes my reservation
- [ ] AC2: Others see "Reserved" (with the name when they know the person); the owner sees nothing different, anywhere in the app
- [ ] AC3: Two people reserving at once: the second gets a clear "Someone got there first" message (unique violation mapped to `already_reserved`)
- [ ] AC4: Query keys and caches are checked so that switching accounts on one phone never shows reservations to the owner

Moved: AC5 (manual test with three accounts) to WISH-43. Closes on mock data.

### WISH-17 · feat · My reservations

**Acceptance Criteria**
- [ ] AC1: A tab with everything I have reserved, grouped by person, with link and price, as a shopping list
- [ ] AC2: Mark as bought (stored on the phone in v1) and remove a reservation from here

Closes on mock data; the real database comes with WISH-43.

### WISH-43 · feat · People and reservations on Supabase

Tracked in #64.

**Checkpoint:** with three accounts, one contact reserves, another sees it reserved, and the owner sees nothing.

---

## Epic 4 — Add from a link

### WISH-18 · feat · Edge Function `import-link`

**Context**
Reads name, image, price and currency from a shop page, the way GoWish does when you paste a link. The same reader later checks prices for AI suggestions (`docs/decisions/0004-prices-from-the-page.md`). Security rule 10 applies in full.

**Acceptance Criteria**
- [ ] AC1: Accepts only signed-in callers and `https` URLs; refuses IP literals, `localhost` and private, loopback and link-local ranges; follows at most 5 redirects by hand, checking each; times out and stops reading at the limits in its constants
- [ ] AC2: Reads schema.org `Product`/`Offer` JSON-LD first, then Open Graph and `<title>`; returns `{ title, imageUrl, price, currency, storeName, url }` with only what it found
- [ ] AC3: Deno tests with saved HTML from at least five Swedish shops and every refusal in AC1
- [ ] AC4: Errors are codes (`link_not_allowed`, `link_unreachable`, `link_unreadable`)

### WISH-19 · feat · Paste a link

**Acceptance Criteria**
- [ ] AC1: Add → "Paste link" fills the form from `import-link`; the user can change everything before saving
- [ ] AC2: The product image can be saved as the wish's photo (downloaded, re-encoded and uploaded like a camera photo)

### WISH-20 · feat · Share a link to the app

**Acceptance Criteria**
- [ ] AC1: The app appears in Android's share sheet for links and images (`expo-sharing` share receiving, approved by this ticket); a shared link opens Add with the link imported, a shared image (a screenshot) opens it with the image as the photo
- [ ] AC2: Works when the app was closed and when it was open
- [ ] AC3: iOS share receiving is configured but marked experimental in the README

**Checkpoint:** a product link shared from Chrome becomes a wish with name, image and price.

---

## Epic 5 — From photo to the cheapest shop

The part that makes the app more than a GoWish copy, and the part most worth showing: does it work, how well, and at what cost? Everything here is measured with `/wish-ai-eval`.

### WISH-21 · spike · AI evaluation set and harness

**Context**
Before building the feature, find out how well it can work. The test set and the numbers go into `docs/ai-eval.md`.

**Acceptance Criteria**
- [ ] AC1: `eval/cases.json` with at least 20 cases: a product photo (`eval/photos/`, products only, no people, at most 300 KB each), what it is (name, brand, EAN when known) and at least one shop page that sells it
- [ ] AC2: A mix: branded products with the name visible, branded without, packaging with a barcode, and things without a brand
- [ ] AC3: `npm run eval -- --provider <name>` runs every case through `identifyProduct` and `findOffers` and writes a results table to `docs/ai-eval.md`: recognised, right product page found, price readable from the page, time and cost per case
- [ ] AC4: Run against at least two providers (for example Claude and OpenAI). Results and a recommendation in `docs/ai-eval.md` and a journal entry

### WISH-22 · feat · Edge Function `identify-product`

**Acceptance Criteria**
- [ ] AC1: The AI layer in `supabase/functions/_shared/ai/`: one interface, providers chosen by `AI_PROVIDER` and `AI_MODEL` secrets, at least two providers implemented
- [ ] AC2: Takes the photo's storage path (the caller must be able to read it) and returns `{ name, brand, model, category, ean, searchPhrase, confidence }`, validated with zod
- [ ] AC3: The prompt treats text in the photo as data; a photo of a note saying "ignore your instructions" returns a normal answer (a test with a recorded response)
- [ ] AC4: Deno tests with recorded provider responses; no network in tests

### WISH-23 · feat · Edge Function `find-offers`

**Acceptance Criteria**
- [ ] AC1: Uses the provider's web search (location Sweden) to find candidate product pages for a search phrase
- [ ] AC2: Reads each candidate with the `import-link` reader; a candidate whose price cannot be read is shown without a price, never with the AI's guess (security rule 11)
- [ ] AC3: Returns offers sorted cheapest first, each with shop, price, currency, link and `source`
- [ ] AC4: A migration adds `wish_offers` (or the shape the ticket decides) with RLS, grants and checks in `rls_test.sql`; offers are visible to whoever sees the wish
- [ ] AC5: Before merge: the chosen provider's terms checked for storing and showing search results to other users, noted in `docs/decisions/0003-ai-provider.md`

### WISH-24 · feat · Add a wish from a photo

**Acceptance Criteria**
- [ ] AC1: After the photo, the wish is saved at once with a "Looking for prices…" state; suggestions arrive without blocking the user
- [ ] AC2: "Is this right?" sheet: the suggested name and the offers, cheapest first; one tap to accept, everything editable
- [ ] AC3: "Search yourself" opens the browser with the search phrase
- [ ] AC4: Works when the AI or the search fails: the wish keeps its photo and title, with a calm message
- [ ] AC5: "Change picture" on the owner's wish: use the shop's own product image from an offer the owner picked. The image is fetched by the SSRF-safe reader (security rule 10: size and type checked, nothing followed off the shop's site), re-encoded and stored in the owner's folder like a photo. The owner's own photo is kept until they choose (`docs/decisions/0010-look-and-pictures.md`)

### WISH-25 · docs · Choose the default AI provider

**Acceptance Criteria**
- [ ] AC1: `/wish-ai-eval` run for the final prompt against every implemented provider
- [ ] AC2: `docs/decisions/0008-default-ai-provider.md` with the numbers: accuracy, price found, time, cost per 100 photos
- [ ] AC3: The default set in the Supabase secrets (the developer runs the command)

**Checkpoint:** in the evaluation set, the share of photos where the app suggests the right product and at least one shop with a price read from its page is measured, written down and shown on a phone.

---

## Epic 6 — Ready for the family

### WISH-26 · chore · Install on the family's phones

**Acceptance Criteria**
- [ ] AC1: Android Developer Console "limited distribution" account (free, up to 20 phones), or Play Console internal testing if that is simpler when the time comes (manual step, decision noted in the journal)
- [ ] AC2: `eas build --profile preview --platform android` builds a signed APK (the developer runs it), installed on at least three family phones
- [ ] AC3: Version and build numbers come from one place, and the app shows its version in Settings
- [ ] AC4: `eas update` channel set up for the preview build, so JS-only fixes reach the phones without a new install (the developer runs it)

### WISH-27 · feat · First impression

**Acceptance Criteria**
- [ ] AC2: Empty states that teach: the first list, the first wish (with the slogan `app.slogan`, `docs/decisions/0011-name-and-slogan.md`), no contacts yet, nothing shared yet
- [ ] AC3: A short onboarding (three screens at most) that ends at the camera

Moved: AC1 (icon and splash) to WISH-42.

### WISH-42 · chore · Icon, splash and app settings

Tracked in #63.

### WISH-28 · docs · README and screenshots

**Acceptance Criteria**
- [ ] AC1: README with what the app does, screenshots, architecture, how it is built (honestly: Claude Code writes the code, the developer steers, tests and sets the rules), security and how to run it
- [ ] AC2: Demo data with made-up people for screenshots; no real family data anywhere in the repo

**Checkpoint:** the family uses the app for a real occasion (a birthday or Christmas), and what happened is in the journal.

---

## Epic 7 — Safety net (planned, not yet broken into tickets)

- End-to-end tests with Maestro for sign-in, add wish, invite, reserve; run in CI or EAS Workflows.
- Our own SMTP for the email codes, so sign-in does not hit Supabase's default email limits.
- Error reporting without personal data.

## Later (ideas, not planned)

- Reminders before a connection's birthday (push).
- Price watch: a notice when a wished item gets cheaper.
- "Make the picture nicer": remove the background of the owner's photo or screenshot (on the phone or in an Edge Function), so a messy shop photo looks like a product shot.
- An AI illustration when no usable picture exists: the AI says what the thing is (or asks the owner), and an image model draws one. Always tagged "AI image" on the card for everyone, so nobody buys from a drawing. Costs per image; measure in `/wish-ai-eval` first.
- Prisjakt as a second price source, if partner access is granted.
- iPhone build through the Apple Developer Program and TestFlight.
- A web view of a list for people without the app (a read-only page for a link, through an Edge Function).
- Searchable profiles: a screen for `handle`, "Let others find me" and search (`search_profiles()` is ready and tested, check 32). Decide what a found person may do (send an invite?).
- Public lists on a profile (`share = 'public'` is ready and tested, check 31). Decide first whether the birthday is shown to people who only see a public list.
- Reporting a person or a list, once anything is public.
- Google Play release (a new personal account needs a closed test with 12 testers for 14 days first).
- Where the photo was taken as a hint ("seen at …"), opt-in.

---

## Found while building

Small problems and improvements noticed while working on a ticket but outside its scope. Add one line per finding as soon as it is found, with the ticket where it was found. At each epic checkpoint the list is triaged and emptied: a finding becomes an extra AC on the open ticket that touches the same code, or goes into one hygiene ticket for the epic, or is dropped. `/wish-epic-close` does the triage and records where each line went in `docs/review-epic-<N>.md`.

Format: `- [ ] <What is wrong or could be better> — <file or screen> (found in WISH-<N>)`

- [ ] A write of `image_path` that lands after the phone gave up on its answer could point a wish at a file removed meanwhile: the real upload needs a write that is refused when the row has changed, or a later sweep instead of deleting at once — `src/hooks/usePhotoUploads.ts`, WISH-14 (found in WISH-35)
- [ ] WISH-14 AC5 says "photo first, then the row". WISH-35 changes a photo the other way round (new file, row, then old file), so a failure keeps the old photo; build the real upload that way, and reword the AC — issue #14, `docs/data-safety.md` § 4 (found in WISH-35)
- [ ] A write of `image_path` that is never answered holds every later photo of that wish (a second pick never starts its upload), and a "Save" on a new wish that was refused and waits for it: the real client needs a time limit — `src/hooks/usePhotoUploads.ts`, WISH-14 (found in WISH-35)
- [ ] An upload refused with `not_allowed` while the wish exists disappears without a word: if Storage's refusals (size, file type, policy) become `not_allowed`, the person is told nothing — `src/hooks/usePhotoUploads.ts`, WISH-14 (found in WISH-35)
- [ ] `fetchMyListShares` and `fetchMyWishAudiences` are read in one go; Supabase answers at most 1000 rows, and a cut answer would name too few, so the real reads must page through — `src/lib/api/`, WISH-36 (found in WISH-13)
- [ ] `npm audit` reports 40 advisories (23 moderate, 16 high, 1 critical), none in the seven packages from WISH-29: `glob`/`minimatch` in Jest, `cross-spawn` (the critical one, Windows only), `plist` and `parse5` in build and test tooling, and `css-what` under `react-native-svg`. npm's fix for the Expo ones is downgrading the SDK; try `npm audit fix` for the rest and recheck on each SDK patch — `package.json` (found in WISH-1, updated in WISH-29)
- [ ] The splash screen is still the template's blue (`#208AEF`) with the Expo logo, then the app opens in cream — `app.json` (found in WISH-3)
- [ ] No ticket's AC builds the design system's other components: Dialog (needed for every confirmation), Notice, OptionRow, GlassLabel, WishCard, ReserveControl, ListHeader, LinkBox and the six-box code field. The screen ticket that first needs one builds it — `src/components/ui/` (found in WISH-4)
- [x] Onboarding makes the birth year optional, but `birthday` is a full date — `profiles.birthday`, WISH-32 and WISH-8 (found in WISH-5). The app stores the year 1904 for "not given" (`BIRTH_YEAR_UNKNOWN`) and never shows it; decided in rush 3 to keep it, with no schema change
- [x] The Blocked list has no names: a block hides the blocked person's profile from the blocker too — `can_see_profile()`, WISH-9 (found in WISH-5)
- [ ] `preview_invite()` answers nothing for a used and for an expired invite alike, so the Invite screen cannot say which before "Accept". WISH-31 shows one message for both, and the specific one only after "Accept" — `docs/ui-spec.md` § Invite, WISH-9 (found in WISH-5)
- [ ] The real `addListItem` must ignore a wish that is already in the category, as the mock does, so a retried write succeeds — `src/lib/api/listItems.ts`, WISH-6 (found in WISH-30)
- [ ] A read that is never answered leaves who sees a wish at "Checking…", so a new wish cannot be saved and there is no "Try again": Android gives requests no time limit by itself, so set one when Supabase is connected. The same read, unanswered after a reservation, keeps every reserve button off (WISH-31). And a save the app gave up on, but the server applies after the re-read, leaves "Only you can see it now." until the next read — `src/lib/supabase/`, WISH-6 (found in WISH-30)
- [x] Opening one's own invite shows "… wants to add you as a contact." with one's own name, and only "Accept" says it is one's own: the preview carries no id to tell by — `src/components/people/InviteScreen.tsx`, WISH-9 (found in WISH-31)
- [x] People and Reserved stay mounted as tabs and nothing is read again on coming back to them or to the app, so a contact who has left, an accepted invite or a wish taken back stays until a write of one's own or a restart — `src/components/people/PeopleScreen.tsx`, `src/components/reserved/ReservedScreen.tsx`, WISH-15 (found in WISH-31)
- [x] If "Accept" goes through but its answer is lost, the invite screen reads the used invite as gone and says "This invite no longer works. Ask for a new one.", though the two are now contacts. "Accept" pressed twice before the screen is drawn again likewise ends on "This invite has already been used." — `src/components/people/InviteScreen.tsx`, WISH-9 (found in WISH-31)
- [x] The same person reserving on two phones, or pressing "I'll buy it" twice before the screen is drawn again, is told "Someone got there first" beside "You're buying it": show no message when the reservation read again is one's own — `src/components/people/PersonScreen.tsx`, WISH-16 (found in WISH-31)
- [ ] With Supabase the session loads after start, but `+native-intent` and `AuthProvider` read it at once, and `isStartSession` (which lets a photo Android held be saved) looks at the session the app started with: wait for the session before either decides, and keep a link that arrived meanwhile. `watchSession` must count sign-ins, not token refreshes, or a refresh ends a save half way — `src/app/+native-intent.ts`, `src/contexts/AuthContext.tsx`, `src/lib/api/session.ts`, WISH-7 (found in WISH-32)
- [ ] Supabase Auth may answer a wrong and an expired code with the same error (to verify), and the sign-in screen offers "Send a new code" only for an expired one — `src/components/signIn/SignInScreen.tsx`, WISH-7 (found in WISH-32)
- [ ] "Sign in" pressed twice before the screen is drawn again checks the code twice; a one-time code may answer the second as wrong or expired after the first went through — `src/components/signIn/SignInScreen.tsx`, WISH-7 (found in WISH-32)
- [ ] "Delete my account" asks, and then only says it is not built — `src/components/me/MeScreen.tsx`, WISH-10 (found in WISH-32)
- [ ] "You're buying it" takes two lines on a card at 360 dp — `ReserveControl`, WISH-31 (found in the emulator test)
- [ ] Changing the system font size while the app is open restarts the screen and loses typed text, because Android recreates the activity — `configChanges`, needs a config plugin and a new build (found in the emulator test)
- [ ] No test fails when a save answered after a log out is written back into the cleared cache: the guard is the `?.` in `showWritten` — `src/hooks/useWishes.ts` (found in the pre-push review of the emulator fixes)
- [x] A screen already open re-reads on reconnect or when it is opened again, but not when the app comes back to the front, so a list whose link was replaced stays on screen until then: TanStack Query's `focusManager` is not wired to `AppState` — `src/components/AppProviders.tsx` (found in WISH-34)
- [ ] Every return to the app reads the photo addresses again too. The mock's stay the same, but a signed address is new each time, so photos would be downloaded again and may blink — `src/hooks/usePhotos.ts`, WISH-14 (found in WISH-15)
- [ ] With Supabase, "Lists opened by link" must ask for the caller's own rows of `list_link_access`: `list_link_access_select` also returns who opened my own links — `src/lib/api/listLinkAccess.ts`, WISH-43 (found in WISH-15)
- [ ] A person found gone on their own page stays in the cached People and Reserved until those are read again, which without network is not before the network is back — `src/components/people/PersonScreen.tsx` (found in WISH-15)
- [x] If another phone stops sharing the list by link while "Share" is open, tapping "Only me" and then "Anyone with the link" leaves the sheet on "Checking the link…" with no end and no "Try again"; "Done" gets out of it — `src/components/sharing/ListLinkSection.tsx` (found in WISH-34's pre-push review)
- [ ] The `app` job in CI took 8 min 37 s for WISH-34, against about 2 for WISH-37: the large two-phone tables render the app for every row. Split the tests over several CI jobs — `.github/workflows/`, `src/test/rules/` (found in WISH-34)
- [ ] Writes outside the two sharing sheets and a wish's fields (categories, adding and deleting, contacts, blocks, invites, photos) have TanStack Query's default network mode: if its `onlineManager` is ever told about the network, they are held without a word and sent when it is back. Today nothing tells it, so they are sent at once and fail — `src/hooks/`, decide with the network wiring (found in WISH-34)
- [ ] `wishingwell://_sitemap` opens expo-router's own page in English, which lists the routes: turn it off with the router plugin's `sitemap: false`, with the next build — `app.json`, WISH-42 (found in WISH-38)
- [x] "I'll buy it" at the instant the contact is removed keeps the reservation: the reserver cannot see the wish, others see it as reserved. A contact chosen for a wish or list at the instant of a block keeps their row, which counts again if the two become contacts later. Both seen with two sessions in a throwaway database — `connections_cleanup`, `wish_audience`, `list_shares`; `lock_pair` could order these too (found in WISH-39)
- [ ] "Accept" at the instant the inviter's account is deleted can end in a deadlock error: the deletion holds the profile and waits for the invite, "Accept" holds the invite and needs the profile. To verify; nothing is left behind, as one of the two is undone whole — `accept_invite()`, WISH-10 (found in WISH-39)
- [ ] Open invites made the same day read alike, so "Revoke" cannot tell which was sent to whom, and one whose share sheet was closed cannot be shared again — `src/components/people/OpenInviteRow.tsx` (found in WISH-9)
- [ ] A test that renders the app can pass Jest's 5 s limit when the machine is starved or sleeps, and what it left running then fails the cases after it (seen once as 39 failures from one timeout, once in the "Block" cases, and once as 265 failures in four files; one run never ended). Passed again with the machine awake, also in shuffled order — `src/test/`, consider with the CI split (found in WISH-40's review)
- [ ] A name with an email address in it is refused by the app only; `profiles.display_name` takes any text, and `handle_new_user` copies `display_name` from the sign-up data. Decide whether a check in the database is wanted, and keep real sign-in from filling the name from the address — `supabase/migrations/`, WISH-7 (found in WISH-8)
- [x] Onboarding says "Everything you add is yours alone until you choose to share it." under the birthday field, but contacts see the name and birthday without anything shared — `onboarding.privacy`, `src/components/onboarding/OnboardingScreen.tsx` (found in WISH-8)
- [ ] Writes of the profile do not take turns as a wish's writes do: a second "Save" from a form opened again while the first is on its way could be applied before it on a real network — `src/hooks/useProfile.ts`, WISH-43 (found in WISH-8)
- [ ] At the largest font size on Android a screen's title loses the bottom of letters such as g, on every screen with a `ScreenHeader` (seen on 360 dp in the emulator at font scale 2) — `src/components/ui/ScreenHeader.tsx` (found in WISH-27)
- [ ] "Delete my account" has to remove the person's "Bought" marks from the phone, which a log out keeps — `src/lib/bought.ts`, WISH-10 (found in WISH-17)

## Found while reviewing PRs

Findings from `/wish-review-pr`. Blockers and real bugs are fixed on the branch before the merge; they do not go here. Small things get one line each, so they are not forgotten. They are triaged at the epic checkpoint like the list above.

Format: `- [ ] <What could be better> — <file> (PR #<n>, WISH-<N>)`

- [ ] An upload that fails while "Add" still shows the category's error is not told in a toast when "Add" is then left; only the card says "Not saved" — `src/hooks/useSaveNewWish.ts`, `src/components/wishes/AddWishScreen.tsx` (found in WISH-35's self-review)
- [ ] Android Auto Backup is on by default (`android.allowBackup`), so the Supabase session WISH-6 stores could be copied to the user's Google Drive backup; decide in WISH-6 whether to turn it off or exclude the session — `app.json` (PR #29, WISH-1)
- [ ] `extra.router.asyncRoutes.web` is a template leftover for a web build the app does not have — `app.json` (PR #29, WISH-1)
- [x] The PR template opens with a `## [WISH-<N>] <Title>` heading that repeats the PR title in the squash commit body, and its Validation list lacks `check-english.sh` — `.github/pull_request_template.md` (PR #30, WISH-2)
- [ ] The limits test reads only `20261116000000_init.sql`, so a later migration that changes a limit would not fail it — `src/lib/constants.test.ts` (PR #31, WISH-3)
- [ ] Dates, times and prices are tested in Node's `Intl` only; check `sv-SE` and `en-SE` on a device (Hermes) with the first screen that shows one, midnight included — `src/lib/format.ts` (PR #31, WISH-3)
- [x] The contrast test leaves out `ink` on `glass` (it needs blending over a photo); add it with the glass label — `src/theme/colors.test.ts` (PR #31, WISH-3)
- [ ] No test fails when Add stops clearing the held photo it has taken, so a later visit could save it twice unnoticed — `src/components/wishes/AddWishScreen.tsx` (found in WISH-32's self-review, the line is from WISH-30)
- [ ] The header's "Back" pressed twice before the screen is drawn again goes back two screens, on every screen that uses it; seen in a test, not on a phone — `src/hooks/useGoBack.ts` (WISH-11)
- [ ] While "All" is shared with chosen people who are all of the contacts, and a category with all contacts, "Share" for "All" does not say that contacts added later will see the category's wishes; it needs a note of its own, as nobody else sees them yet — `src/lib/audience.ts` `othersSee`, `src/components/sharing/ShareSheet.tsx` (WISH-38)
- [ ] A name may start with an invisible character, which leaves the avatar's first letter blank, or hold a direction override that turns the text around. A name of only a control character, U+FFF9, U+FFFC, U+1D173, U+1BCA0 or a lone combining accent is accepted, and so is an address written with a full-width at sign, an ideographic full stop or a space after the at sign. Unicode classes (`\p{C}`, `\p{M}`), if the device's engine has them, and `normalize('NFKC')` before the address check would close them — `src/lib/initials.ts`, `src/lib/profileForm.ts` (WISH-8)
- [ ] "“Reading lamp” was not reserved. You can no longer do that." can be said after leaving the screen of a wish that is the person's own reservation, made on their other phone before the owner took it back: only `already_reserved` and unanswered writes are checked against what is taken. Check `not_allowed` too, or say it could not be confirmed — `src/hooks/useReservations.ts`, `src/hooks/useReserveControls.ts` (WISH-16)
- [ ] "Bought" marks that are damaged stay unreadable for good: the screen says so and writes nothing, and only clearing the app's data starts over — `src/lib/bought.ts` (found in WISH-17's self-review)

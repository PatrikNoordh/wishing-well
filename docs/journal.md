# Journal

The project diary. One short entry when a ticket teaches something, a decision is made or something goes wrong — material for the README and the portfolio. Newest first.

Format:

```
## YYYY-MM-DD — <ticket or topic>
**What happened:** …
**What I learned / decided:** …
**Next:** …
```

---

## 2026-12-26 — The third rush: other people, and a promise tested harder
**What happened:** WISH-38, WISH-39, WISH-9, WISH-40, WISH-8, WISH-27, WISH-15, WISH-44, WISH-45, WISH-41, WISH-16 and WISH-17 were built, reviewed and merged: inviting, removing and blocking people, the welcome, screens that read again by themselves, opening someone's wish, and reserving it, undoing that and marking it bought. 3,960 tests became 4,772. The app still runs on made-up data, four migrations, three of them new, wait for the project (WISH-6), and nothing has been tried on a phone.
**What I learned / decided:** WISH-44 and WISH-45 were not in the plan. WISH-39 closed what can go wrong when two people act at the same instant, and its reviews found two more cases: a trigger that cleans up afterwards does not see what another session has not finished yet, so both have to take the same lock first. The reviews also questioned the promise that an owner never learns a wish is reserved, and I decided what it covers: everything a person can do with their account, through the app and its API, but not someone running SQL straight against the database. Reservations are now read through functions, which leaves less to rely on than a policy on a table. Tests still miss what only a screen shows: an empty state hid a new section in the emulator while every test passed. And a full test run on an overloaded machine failed 265 tests in four files; each file began with a timeout, and all four passed alone.
**Next:** Try all three rushes on the phone, then connect Supabase (WISH-6).

## 2026-12-24 — The second rush: my own wishes, and two phones at once
**What happened:** WISH-37, WISH-11, WISH-12, WISH-13, WISH-35, WISH-33 and WISH-34 were built, reviewed and merged: edit and delete, categories, sharing lists and single wishes, photos that upload in the background, and sharing by link. 742 tests became 3,960. Everything still runs on made-up data, and none of it has been tried on a phone.
**What I learned / decided:** The hard part was one owner with two phones. A sheet that was behind could share a wish again that had just been hidden on the other phone. "Who can see this?" was stopped twice by the last review and parked, and I chose to lock the choices until the sheet has finished reading. The bugs of the same kind were found when a fix came with a table of every order things can happen in, not only the reported one: one such test found a second way to lose a photo. A client still cannot make a save of several writes one step, so that waits for a database function. CI then ran out of memory without a single failing test: React Native's Jest setup records every call to `performance.now` until the file ends, 6 MB per test. Splitting the file would have hidden it; a heap snapshot showed it, and one line fixed it. One full test run failed 793 tests on a heavily loaded machine, and the cause was never found.
**Next:** Try both rushes on the phone, then rush 3: other people.

## 2026-12-23 — The app in the emulator, and what the tests could not see
**What happened:** The development build ran in the Android emulator for the first time, clicked through as all four made-up people. Sharing, reserving and signing in held. What broke was the look: square corners behind the selected tab, tab labels running into each other and a cut-off birth year at the largest text, and a new wish that said "New wish" for a moment after it had been named.
**What I learned / decided:** 736 tests had passed, because Jest never draws anything. Android gives a background square corners when it is added after the view was first drawn, so the tab always has one, transparent when it is not selected. A saved wish now shows what the write answered at once, but its label still says "Checking…" until it has been read again: a name may be shown early, who sees it may not. Back did nothing in the emulator after signing in. I blamed the development client first, and was wrong: with the emulator's keyboard turned off it worked.
**Next:** Back, the keyboard and TalkBack on a real phone.

## 2026-12-23 — The first rush: the whole app on mock data
**What happened:** WISH-29, WISH-4, WISH-5, WISH-30, WISH-31 and WISH-32 were built and reviewed in one go, on stacked branches: the building blocks, four made-up people with their own view of the data, my wishes and adding one, people and reserving, sign-in and settings. 736 tests pass. Nothing has been tried on a phone yet, and there is no backend.
**What I learned / decided:** The last review stopped two tickets that had already passed the first one, both times over timing. In WISH-30 a slow read that finished after a save made the app call a shared wish private, partly because of the fix from the round before. In WISH-32 a photo handed over just after logging out became the next person's wish. Both times the fix was a rule instead of a patch: read again only after stopping the reads under way, and whatever was started ends with its session. I also decided that a new wish is private until its form is saved. And 736 green tests say nothing about how the app feels in the hand, so the phone comes next.
**Next:** The development build on the phone, then connecting Supabase (WISH-6).

## 2026-12-22 — A workflow for rushing
**What happened:** Took over the stages from my project hus-tomte: a failing test first, a fresh reviewer that has not seen the build, every guard broken on purpose, and a last reviewer that only tries to break it. New here is `/wish-rush`, which builds ticket after ticket, each branch stacked on the one before, and asks once at the end whether to ship them.
**What I learned / decided:** The app is for me and my closest for now, so speed comes before a store release. What costs time is waiting for me, not the reviews, so those stay and the questions, the phone tests and the merges are collected instead. Squash merges and stacked branches only work together if each branch remembers which commit it started from. The rush goes frontend first: the whole app on mock data, tried on a phone, before the backend is connected.
**Next:** The first rush, from WISH-4.

## 2026-11-25 — WISH-3: two languages and the theme
**What happened:** Text, colours, sizes and formats each got one home. Every guard was broken on purpose and seen to fail: a missing Swedish key, a misspelled key, a limit that differs from the database, a whole-library icon import. The contrast test found one bad pair in the design system: dark text on the pressed accent was 4.24:1 in light mode, so the design system and the app now use a slightly lighter shade (`#C18F74`, 4.51:1).
**What I learned / decided:** English formats prices and times as in Sweden too (`en-SE`): with `en-GB` the same price reads "SEK 1,299" instead of "1 299 kr". Fonts and icons are imported one file at a time, because Metro would otherwise bundle every weight and every icon.
**Next:** A new development build (three native modules), then WISH-4.

## 2026-11-24 — WISH-2: CI that fails when it should
**What happened:** CI was already green, so the work was proving it can go red. A throwaway commit let the owner see reservations on their own wishes and added an unused variable. The RLS job stopped at check 19 ("owner sees reservations"), but the lint step would have passed: `expo lint` exits 0 on warnings. It now runs with `--max-warnings 0`. The `app` job also lost its "skip without a `package.json`" guard from before the app existed, which would have shown green with nothing checked. Branch protection then failed with a 403: GitHub Free only protects branches on public repos. The repo was made public after a scan of every file version, issue and PR for keys and personal data found none.
**What I learned / decided:** Green only means something once you have seen red. A guard written for the time before something exists has to go when it arrives, or it turns into a silent pass. `main` now takes changes only through a PR with all four jobs green, for the admin too. Every PR is squash-merged from now on, so `main` gets one commit per ticket, titled by the PR in the commit convention, while throwaway commits like this ticket's deliberate break stay on the branch.
**Next:** WISH-3, Swedish and English, and the theme.

## 2026-11-21 — WISH-1: the Expo app
**What happened:** Created the app from the SDK 58 default template, kept only the 12 of its 23 runtime dependencies that an empty Expo Router app needs, and added a development build, ESLint with Prettier, Jest with React Native Testing Library, and EAS profiles. Three surprises: npm refused to install the test tooling until `react-dom` was pinned to React's exact version (an optional web peer of Expo Router); TypeScript 6 no longer loads `@types/*` packages by itself, so the Jest globals are named in `tsconfig.json`; and in Jest `expo-constants` has no app config, so the start-screen test feeds it `app.json`.
**What I learned / decided:** A template is a demo as much as a starting point: every dependency left in is one more thing to build, update and explain. The permission texts are written in English, and Expo's `locales` setting carries the Swedish ones into the iOS build; Android shows its own system dialog. An `expo prebuild` in a scratch folder showed both in the generated projects before any build credit was spent.
**Next:** The first development build on the phone, then WISH-2.

## 2026-11-20 — English as the working language
**What happened:** The docs, tickets and skills named the UI by its Swedish labels, while everything else was in English. Rewrote them all in English, with a glossary of UI terms (en → sv) in `docs/ui-spec.md`, made `en.json` the language every string is written in first, and added `scripts/check-english.sh` and a `language` CI job that fail on Swedish letters outside `sv.json` and a short allowlist. The RLS test data is in English now too.
**What I learned / decided:** The language users start in (Swedish) and the language the project is written in (English) are two separate choices. The first version of the check passed everything, because the allowlist variable never reached perl; a check is only trusted once it has been seen to fail.
**Next:** Start WISH-1.

## 2026-11-19 — App id, tabs and icons
**What happened:** Chose the app id `se.noordh.wishingwell` (0011), four tabs around the camera and Lucide icons (`docs/decisions/0012-tabs-and-icons.md`).
**What I learned / decided:** The app id is the one name that can never change, so it was decided before the first build, not during it.

## 2026-11-19 — Slogan per language, and a portfolio project
**What happened:** The slogan follows the app language (`app.slogan`): "Ooh, I want one of those!" in English, with its Swedish translation in `sv.json`. The app is the developer's own portfolio project, not the degree project, but it is still built as a real product to be released.
**What I learned / decided:** The old name found its place as the Swedish slogan. Without a degree deadline the order of the epics stays, but the pace follows LIA and the course.

## 2026-11-19 — New name: Wishing Well
**What happened:** Renamed the app from "Åh, en sån vill jag ha" to Wishing Well, and the repo from `ah-en-san` to `wishing-well`, before the repo exists (`docs/decisions/0011-name-and-slogan.md`). The old joke lives on as a slogan: "Ooh, I want one of those!".
**What I learned / decided:** A name has to survive an icon label, a search box and two languages. Personality can live in a slogan instead. Renaming before the first commit cost one search and replace; the package identifier is the one name that can never change later, so it waits for a deliberate choice.
**Next:** Decide the bundle identifier and the Swedish slogan, then create the repo and start WISH-1.

## 2026-11-18 — PawPals look, and pictures
**What happened:** Built a clickable prototype (Design artifact) with the first warm design and three light variants, then a fourth in the colours of PawPals, an earlier app built with classmates. Chose the PawPals look; the design system now uses it (`docs/decisions/0010-look-and-pictures.md`).
**What I learned / decided:** Real product photos changed what looked right: the interface should be quiet and let the products be the colour. Most wishes will start as screenshots from shopping online. A bad picture is best replaced by the shop's own image of the exact product; an AI-drawn image is a last resort and must say so, since a gift giver could buy from a drawing.
**Next:** Create the repo and start WISH-1.

## 2026-11-16 — Links, blocks, and preparing for search
**What happened:** Added "Anyone with the link" as a fourth way to share a list, blocking, and the schema for searchable profiles and public lists before there is a screen for them (`docs/decisions/0009-links-blocks-and-search.md`). 8 new RLS checks (34 in all). 21 of the new guards were broken on purpose; 19 were caught at once. The two that survived are block checks that a block already makes redundant on every other path, so they stay as a second layer and are written down as such.
**What I learned / decided:** Preparing the data model costs little while there are no users, and a column on a table with real data costs a lot later. A link needs an account, because "take it back" only works if you know who opened it. Being findable must not open anything but a name, otherwise search would leak birthdays.
**Next:** The design system in the warm style, then the screens.

## 2026-11-16 — Sharing like Google Docs

**What happened:** Showed the first model (partner and friends as roles, a visibility per list) to the first users, and it did not match how they think. They want to pick people, keep one long list with categories, share a whole category in one tap, and still hide a single wish from everyone but one person. Also chose the name "Åh, en sån vill jag ha" and a warm, playful look (peach, coral, cream) after comparing three AI-generated mockups.

**What I learned / decided:** Rebuilt the schema around folders and files: "All" and categories are lists that can be shared, a wish follows its lists unless it overrides them, and everything starts private (`docs/decisions/0007-sharing-model.md`). All visibility now goes through two functions, which made the rules easier to test: 26 RLS checks, and every guard in them was broken on purpose once. One guard survived at first (that every path needs a current connection), so a test was added that plants a leftover choice and proves a former contact still sees nothing.

**Next:** The design system, then the repo.

---

## 2026-11-15 — The idea, research and the plan

**What happened:** The idea came from a real moment: seeing something in a shop and wanting to save it without hunting for a link. Researched the market and the technology before writing any code.

- GoWish dominates wish lists in Sweden (close to one million registered Swedish users) but is built around links from web shops. Photo-first apps exist (Trove, Klarna's Shopping Lens), but none combine a photo, the cheapest shop and a shared list with secret reservations.
- Location as a hint turned out to be weak: Android's photo picker strips location by default, and most gifts are ordered online anyway. Dropped for v1 (`docs/decisions/0005-no-location-in-v1.md`).
- Google's search grounding for Gemini does not allow storing links or showing results to other users, which is exactly what a shared wish list does. The AI is kept behind one interface and prices are read from the shop's own page (`docs/decisions/0003-ai-provider.md`, `0004-prices-from-the-page.md`).
- Swift was ruled out: the family uses Android. Flutter was ruled out: it is Dart, and the rest of the stack is TypeScript (`docs/decisions/0001-expo-react-native-typescript.md`).

**What I learned / decided:** Build the plan, the rules and the schema first, the same way as mini-ATS. The schema and its RLS checks were written and run on Postgres 16 before any app code, and each key guard was broken on purpose once to see its check fail.

**Next:** Create the repo, import the tickets, start WISH-1.

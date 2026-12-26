# Wishing Well

*Ooh, I want one of those!*

A wish-list app for Android and iPhone. See something you want, take a photo, and it lands on your list. The app works out what it is and which online shops sell it, cheapest first. You choose who sees what, like sharing in Google Docs: your partner, your family, a friend. They can reserve a gift so nobody buys the same thing twice — and you never see what has been reserved.

> **Status:** most screens are built and run on made-up data. The database is written and tested locally, but the app is not connected to it yet (WISH-6). The plan is in [`TICKETS.md`](TICKETS.md); the live tickets are the GitHub issues.

## Why

Wish-list apps like GoWish are built around links from web shops. But the moment you want something is often in a real shop, or in a friend's kitchen, with a phone in your hand and no link. This app starts from the photo, and does the searching for you.

It is built first for one family and their friends, and with the foundations to be released in Google Play and the App Store later. It is a portfolio project built as a real product, made during the YH programme Mobile App Developer, and the process is documented as it happens.

## What it does

- **One long list, "All",** with every wish, and **categories** (Christmas, Birthday, Home decor …) to find your way. A wish can be in several.
- **Private until you share.** Share a whole list or category with all your contacts or with chosen people, in one tap. Override a single wish: only these people, or only me.
- **Wishes** with a photo, a link, a price, a shop and a note. A small glass label shows you who sees each one.
- **Contacts:** invite people with a link. Nobody sees anything you have not shared with them, not even the names of your lists.
- **Reservations:** "I'll buy it." Everyone else who sees the wish sees it is taken. The owner never does.
- **From a link** (epic 4): share a product page to the app and it fills in the name, image and price.
- **From a photo** (epic 5): AI recognises the product, finds shops that sell it, and the app reads each shop's price from its own page, cheapest first. AI only suggests; you decide.

## How it is built

Claude Code writes the code. I plan the work, set the rules, review every change, test it on real phones and decide what ships. The rules are in [`CLAUDE.md`](CLAUDE.md), the workflow runs through project skills in [`.claude/skills/`](.claude/skills/), and every change goes through a ticket, a branch, a pull request, a review and green CI. The same way of working as my earlier project [mini-ATS](https://github.com/PatrikNoordh/mini-ats).

## Stack

- **App:** Expo (React Native) with TypeScript and Expo Router, one codebase for Android and iPhone. TanStack Query for data, zod for validation
- **Backend:** Supabase — Postgres with Row Level Security, Auth with email codes, Storage, Edge Functions (Deno)
- **AI:** behind one interface, so the provider can be swapped; measured with a fixed set of test photos ([`docs/ai-eval.md`](docs/ai-eval.md))
- **Builds:** EAS Build; Android APK for the family first

## Security in one paragraph

Every table has Row Level Security and explicit grants, and the policies are tested in CI against a real Postgres ([`supabase/tests/rls_test.sql`](supabase/tests/rls_test.sql)). The one rule the app rests on — the owner of a wish never learns it is reserved — has its own checks, including that the owner cannot find out by trying to reserve. Photos are re-encoded on the phone, so no location leaves it. More in [`docs/data-safety.md`](docs/data-safety.md).

## Docs

| Doc | What it holds |
|---|---|
| [`docs/requirements.md`](docs/requirements.md) | Who the app is for and what it must do |
| [`docs/ui-spec.md`](docs/ui-spec.md) | Every screen and its states |
| [`docs/architecture.md`](docs/architecture.md) | How the parts fit, and the main flows |
| [`docs/data-safety.md`](docs/data-safety.md) | Where data lives, who may read and write it, and the test behind each rule |
| [`docs/error-codes.md`](docs/error-codes.md) | Every error code and where it comes from |
| [`docs/decisions/`](docs/decisions/) | Why things are the way they are |
| [`docs/ai-eval.md`](docs/ai-eval.md) | How well the AI works, measured |
| [`docs/journal.md`](docs/journal.md) | The project diary |

## Run locally

The app runs as a **development build** (a debug build of this app with `expo-dev-client`), never in Expo Go: it uses native modules Expo Go does not have.

**Once per machine:** Node 22 or later, [Android Studio](https://developer.android.com/studio) with an emulator, and an [Expo account](https://expo.dev) for EAS Build (`npx eas-cli@latest login`).

**Install:**

```bash
npm ci
cp .env.example .env.local   # fill in from Supabase (from WISH-6)
```

**Build and install the development build** (once, and again whenever a native module or an `app.json` plugin changes; the PR says so). Builds run on EAS and cost build credits:

```bash
npx eas-cli@latest build --profile development --platform android
```

When it finishes, open the build's link on the phone, or scan its QR code, and install the APK. For the emulator, answer yes when `eas build` asks to install it, or drag the APK onto the running emulator.

On a Mac, the iOS Simulator needs no Apple Developer account: `npx eas-cli@latest build --profile development-simulator --platform ios`, then drag the `.app` onto the simulator.

**Start Metro** and open the app:

```bash
npm start          # then press a for the Android emulator, or scan the QR code with the phone
npm run android    # starts Metro and opens the app in the running emulator
```

The phone and the computer must be on the same network (or run `npx expo start --dev-client --tunnel`).

**The small-screen emulator.** Every screen must work at 360 dp wide with large fonts (`CLAUDE.md` § UI and UX). In Android Studio → Device Manager → Create Virtual Device → Phone → **Small Phone** (720 × 1280, xhdpi: 360 dp wide), with the newest Google Play system image. Then, with the emulator running:

```bash
adb shell settings put system font_scale 1.3   # large fonts; 1.0 resets
```

The same emulator doubles as the second account in manual tests (owner on the phone, a contact in the emulator).

**Made-up data.** Until the backend exists the app runs on a mock store in `src/lib/api/mock/`: four made-up people, kept in memory and reset when the app restarts. Sign in with `anna@example.com` (or `bo@`, `cleo@`, `dan@`) and any six digits; any other address is a new person. In a development build, open **Me** and then **Developer screen** to view the app as each of them, or to make the data fail, and photo uploads slow or fail. A release build (`preview` or `production`) stops at start on purpose, so made-up data never reaches anyone.

**Checks** (the same as CI):

```bash
bash scripts/check-english.sh
npm run lint
npx tsc --noEmit
npm test
npm run build      # expo export for Android and iOS: catches bundling errors without a native build
```

RLS tests against a local Postgres (no Supabase needed), and the tests where two sessions act at once:

```bash
bash supabase/tests/run_local.sh
```

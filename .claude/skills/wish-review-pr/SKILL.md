---
name: wish-review-pr
description: "Stage 2: fresh, read-only review of a Wishing Well branch or pull request before it merges into main: security and RLS, the reservation promise, data layer rules, TypeScript, UI rules, tests and PR hygiene. Use when asked to review a PR, review this branch, or check a PR before merge."
argument-hint: "WISH-<N>, optionally 'base <commit>' for a stacked branch, or a PR number, e.g. 12. Without it, the current branch is reviewed against main"
allowed-tools: Bash(gh repo view *), Bash(gh pr view *), Bash(gh pr diff *), Bash(gh pr checks *), Bash(gh issue view *), Bash(git diff *), Bash(git log --oneline *), Bash(git rev-parse --abbrev-ref HEAD), Bash(grep -rn *), Read, Glob, Grep
---

# PR Review — Wishing Well

Reviews code before it merges into `main`. `main` is what the family's phones get, so this is the last stop.

The argument is: `$ARGUMENTS`

**If this conversation built the change, stop** and ask for a new session: the review works because it has not seen how the change was made. A fresh subagent has not, and counts as a new session (`CLAUDE.md` § Stages).

**Read-only.** Never edit, switch branch or commit. The one file you write is the report. Don't read `build.md` before Step 4.

```bash
REPO=$(gh repo view --json nameWithOwner -q .nameWithOwner)
```

---

## Step 1 — What to review

With a PR number:
```bash
gh pr view <number> --repo "$REPO" --json number,title,body,files,commits,baseRefName,headRefName
gh pr diff <number> --repo "$REPO"
gh pr checks <number> --repo "$REPO"
```

Without one, review the current branch. `<base>` is the commit in the argument for a stacked branch, otherwise `origin/main`:
```bash
git status --short --branch
git rev-parse HEAD
git diff <base>...HEAD --name-only
git diff <base>...HEAD
git log --oneline <base>..HEAD
```

For a PR, confirm that it targets `main`. Find the issue (`Closes #<n>`, or the `[WISH-<N>]` title) and make your own list of its acceptance criteria before reading what the build says about them.

---

## Step 2 — Read every changed file in full

Read each file completely before forming an opinion. Do not review code you have not read. For changed functions, also read their callers.

---

## Step 3 — Checks

### Security (any failure is a 🔴 blocker)
- **The reservation promise (rule 1):** nothing in the diff lets the owner learn that their wish is reserved — no column, count, sort order, badge, cached query, notification, log line or error message that differs for the owner depending on reservations
- No service role key in `src/` or any `EXPO_PUBLIC_*` variable: `grep -rn "service_role\|SERVICE_ROLE" src/`
- No secrets, keystores or `.env` files in the diff
- Edge Functions verify the caller first, read with the caller's JWT, and use the service role only for the one privileged action
- A function that fetches a URL follows rule 10: https only, private and local addresses refused, redirects checked hop by hop, time and size limits — with tests for the refusals
- New tables: RLS enabled, policies written, explicit grants, and a matching check in `supabase/tests/rls_test.sql`
- Changed RLS policies or grants: flag it and explain the effect
- A new migration follows `CLAUDE.md` § Workflow, and the PR says it was applied or will be before the merge
- No client code sends `owner_id` or `reserved_by`
- AI output is zod-validated, shown as a suggestion, and never saved without the user's confirmation; a shown price comes from the shop's page (rule 11)
- Photos are re-encoded before upload (rule 12)

### Data layer
- Supabase calls only in `src/lib/api/`. Components use hooks from `src/hooks/`
- Query keys include the signed-in user's id; sign-out clears the cache
- Mutations invalidate the right keys. Errors reach the UI as an error state or a toast, never silently
- Supabase results check `error` before using `data`

### TypeScript
- No `any`, no `as` casts that silence errors, no `@ts-ignore`
- External input (route params, forms, function bodies, AI output, fetched pages) validated with zod

### UI
- Files follow `CLAUDE.md` § Code structure. A screen part (a sheet, a card, a form section) written inside a route file in `src/app/`, or several components in one file outside that section's exception, is a 🟡 warning
- Reuses `src/components/ui/` and `src/components/States.tsx` instead of new one-off components (🟡)
- Every string through `t()`, written in `en.json` and present in `sv.json`. A string in only one locale file, or hardcoded text in a component, is a 🟡 warning
- No hex or rgb outside `src/theme/`; styles through `StyleSheet` with theme values, inline styles only for runtime values; no magic numbers outside `src/lib/constants.ts` (🟡)
- Edge Functions and the database return error codes, never user-facing text; the app translates them through `docs/error-codes.md` (🟡)
- Loading, empty and error states; no-network behaviour
- 360 dp wide, dark mode, large system fonts, accessibility labels, 48 dp targets
- Adding a wish is still at most two taps from start to camera; nothing waits for the AI

### Native
- A new native module or `app.json` plugin is flagged in the PR, with the development build step

### Tests and CI
- New pure logic has a unit test; Edge Function handlers have Deno tests without network
- Each new test would fail without the change, and checks everything its name claims
- Run `CLAUDE.md` § Checks and give counts, not "passed"
- For a PR, `gh pr checks` shows the `language`, `app`, `functions` and `rls` jobs green. If not, it is a blocker
- The manual test steps say who each step is run as, and whether they were run on a phone. Not run yet is fine when it says so (`CLAUDE.md` § Definition of done)

### Quality bar
- The change meets the quality bar in `CLAUDE.md`: edge cases handled, no dead code or stray `console.log`, no `TODO` without an issue, nothing outside the ticket's scope

### PR hygiene
- Branch `wish/WISH-<N>-...`, commits `(MODEL_NAME) <type> [WISH-<N>] ...`. Throwaway and work-in-progress commits on the branch are fine: the PR is squash-merged (`CLAUDE.md` § GitHub)
- The title follows the commit convention, `(MODEL_NAME) <type> [WISH-<N>] description`, in at most 65 characters: it becomes the commit title on `main`
- The description is the squash message only: Why, What and an optional Note in 3 to 8 lines, plus `Closes #<n>`. Why gives the reason and does not repeat the title, and someone who never saw the PR understands it. No hints, checklists or footer. It becomes the commit body on `main`, so a wrong title or description is a 🟡 warning, fixed before the merge
- The PR report is one comment, with what changed, every AC, the manual test steps, tradeoffs and validation
- Every acceptance criterion in the issue is either covered or explained
- The PR body, the docs and the comments name the UI by its English text (`CLAUDE.md` § Language): a Swedish label where "**Who can see this?**" is meant is a 🟡 warning, fixed in the PR body before the merge. `scripts/check-english.sh` catches it in the repo, not in the PR body

### Data safety
- Run `/wish-data-safety` in diff mode on the branch, with the same `<base>`. It answers in one line when no data path is touched; otherwise its risk table goes into the review as it is
- A 🔴 row (the owner can learn about a reservation, data lost, or seen or changed by someone who should not) is a blocker, fixed on the branch before the merge
- 🟡 and 🟢 rows follow the rules below: fixed if quick, otherwise one line each in `TICKETS.md` § Found while reviewing PRs
- If the diff changes a chain, a policy, a grant or a guard, `docs/data-safety.md` is updated on the branch

---

## Step 4 — Output

Now read `build.md` in the stage folder, if it is there. A claim in it that the code does not support is a finding.

Print the report, and save it as `review.md` in the stage folder. Give each issue its trigger and its effect. Something without them is a question, not a finding. "No issues" is a good result: say what was checked.

```
## Code Review — [WISH-<N>] <PR title>

Reviewed: <full sha>
**Status:** ✅ Approved | ⚠️ Needs changes | ❌ Blocked

### Summary
<2–3 sentences>

### Issues
| Severity | File:line | Issue |
|----------|-----------|-------|
| 🔴 Blocker | … | … |
| 🟡 Warning | … | … |
| 🟢 Suggestion | … | … |

### Data Safety
<The risk table from /wish-data-safety, or its one line>

### Acceptance Criteria
- AC1: <text> — ✅ <file:line> / ⚠️ partial / ❌ missing

### Checks That Failed
<Only the failed items from Step 3>

### What Was Done Well
<Specific, concrete good patterns>

### Verdict
<Clear recommendation and why>
```

If reviewing a real PR, ask the developer before posting the review as a comment (`gh pr comment`). When the status is ✅ Approved, the same yes also ticks the issue's ACs that the review marked ✅, if they are still `- [ ]`. Edit the body through a file in the scratchpad directory (`gh issue edit <n> --body-file`), as in `/wish-git-ship` Step 7, and say which ACs were ticked. Never tick an AC the review marked ⚠️ or ❌.

## Severity

- 🔴 **Blocker:** a security rule broken, the reservation promise at risk, missing RLS or grants, a 🔴 data-safety risk, failing CI, a type error, an AC claimed but not implemented. Do not merge
- 🟡 **Warning:** missing state, missing test, hardcoded value, hygiene. Fix before merge if it is quick
- 🟢 **Suggestion:** optional improvement

## Rules

- Do not invent issues that are not in the diff
- Do not suggest refactors outside the PR's scope
- Never approve a PR with a 🔴 blocker
- Never approve or merge on the developer's behalf. The review is advice
- `/wish-self-review` in the build session fixes 🔴 blockers and real bugs on the branch before the merge, and logs the rest. Log 🟢 suggestions, and 🟡 warnings that are not quick to fix, as one line each in `TICKETS.md` § Found while reviewing PRs, with the PR number

---
name: wish-git-ship
description: "Stage 5: ship a finished Wishing Well ticket branch: make sure the reviews cover this exact code, validate, sync with main, commit what is left, push and open a PR that closes the issue. Use when: shipping a finished ticket, sending code for review, pushing a completed change, opening a PR."
argument-hint: "Optional: WISH-<N> or extra notes for the PR description"
allowed-tools: Bash(git status), Bash(git diff --stat), Bash(git diff *), Bash(git log --oneline *), Bash(git add *), Bash(git commit -m *), Bash(git rev-parse --abbrev-ref HEAD), Bash(git rev-parse --abbrev-ref --symbolic-full-name @{u}), Bash(git fetch origin), Bash(git rebase origin/main), Bash(npm run lint), Bash(npx tsc --noEmit), Bash(npm test), Bash(npm run build), Bash(bash supabase/tests/run_local.sh), Bash(gh repo view *), Bash(gh issue list *), Bash(gh issue view *), Bash(gh pr view *)
---

# Git Ship — Wishing Well

Ships the current `wish/WISH-<N>-...` branch and opens a PR to `main`. Run every step in order.

`git push` and `gh pr create` are deliberately **not** in `allowed-tools`: Claude Code asks before each, as `CLAUDE.md` requires. Running this skill is the developer's request to ship, so say yes to those prompts.

Never run this skill without the developer's yes to ship this ticket. `/wish-rush` runs it once per ticket after that yes (`CLAUDE.md` § Merging).

The optional argument is: `$ARGUMENTS`

```bash
REPO=$(gh repo view --json nameWithOwner -q .nameWithOwner)
```

---

## Step 1 — Verify the branch

```bash
git rev-parse --abbrev-ref HEAD
```

- On `main`: **stop**. Direct pushes to `main` are not allowed. Use `wish-git-branch-and-ship`
- The branch must follow `wish/WISH-<N>-...`. Extract `WISH-<N>`
- Exception: an epic close-out branch `wish/epic-<N>-review` from `wish-epic-close`. Use `[Epic <N>]` wherever this skill says `[WISH-<N>]`, skip the issue lookup, and leave out `Closes`. In the PR report, link the issues the close-out changed instead (the ACs it added and the hygiene ticket it created)
- Find the issue:
  ```bash
  gh issue list --repo "$REPO" --state all --search "WISH-<N> in:title" --json number,title,url,body --limit 10
  ```
  Use the one whose title starts with exactly `[WISH-<N>]`. Note its number and URL. If none exists, warn and continue without `Closes`

- Work without a ticket, `wish/<short-name>`: use the area word, such as `[setup]`, skip the issue lookup and leave out `Closes`

**Do the reviews cover this code?** Work out the level from the diff (`CLAUDE.md` § Stages) and read the reports in the stage folder:

| Level | Needed |
|---|---|
| Docs | `self-review.md` on this commit |
| Normal | `review.md` without an open 🔴, and `self-review.md` on this commit |
| Risky | The same, and `prepush.md` with ✅ GO on this commit |

A later commit that changes only docs is fine. Anything else is unreviewed code: stop and say which stage to run. If the developer says to ship anyway, write `Skipped stage: <which, and why>` in the squash message's Note.

---

## Step 2 — Validation

Run everything in `CLAUDE.md` § Checks, side by side, also the rows for `supabase/` when the branch touches it.

A check that cannot run here (no Postgres or Deno) is noted for CI in the PR report's Validation section, never left out silently.

**If anything fails, stop and fix it before continuing.**

---

## Step 3 — Sync with main

```bash
git fetch origin
git rebase origin/main
```

On conflicts, `git rebase --abort`, then **stop and report**. Never resolve conflicts automatically. After a rebase, run Step 2 again.

A rebase gives the commits new names, so the reports no longer name `HEAD`. They still count when the change itself is the same: `git diff origin/main...HEAD | git patch-id --stable` prints the same id before and after. A different id goes back to `/wish-self-review`.

### Stacked branches

A branch from a rush starts from the ticket before it, not from `main`. That ticket reaches `main` as **one new** squash commit, so a plain rebase would replay its old commits and conflict. Take the branch's **Base** from `.wish/rush.md` and move only this ticket's own commits:

```bash
git diff <Base>...HEAD | git patch-id --stable
git rebase --onto origin/main <Base> wish/WISH-<N>-short-description
git diff origin/main...HEAD | git patch-id --stable
```

- The ticket below must be merged first. If it is not, stop: this PR would contain both
- The same id: go on. A different id: back to `/wish-self-review`
- Then write the new tip in the rush log. The branches above keep their own Base: it is an old commit, and that is right
- Only branches that were never pushed are moved this way, so nothing needs a force-push

---

## Step 4 — Commit what is left

1. `git status` and `git diff --stat`
2. Clean working tree: go to Step 5
3. Otherwise commit with `wish-git-commit`: logical groups, files staged by name, never `git add .`
4. **If a commit fails, stop**

---

## Step 5 — Push

1. Show the branch's commits: `git log --oneline origin/main..HEAD`
2. Check every subject follows `(MODEL_NAME) <type> [WISH-<N>] ...` and list any that do not
3. Push: `git push -u origin <branch>` (no upstream) or `git push`
4. Never force-push. If a rebase means an already-pushed branch needs `git push --force-with-lease`, stop and ask the developer to run it themselves. To avoid that, don't rebase a pushed branch: press **Update branch** on the PR, or `gh pr update-branch <number>`, which adds a merge commit that the squash removes

**If the push fails, stop.**

---

## Step 6 — Open the PR

Every PR is squash-merged (`CLAUDE.md` § GitHub): the title becomes the commit title on `main` and the description becomes its body. Write both for the history.

Two texts, both in English and naming the UI by its English text (`CLAUDE.md` § Language). Use `pr.md` and `report.md` from the stage folder if they are there and still true for this commit.

**1. The description, `pr.md`**, is the commit message and nothing else (`CLAUDE.md` § GitHub):

```text
Why: Two people could buy the same gift, because nobody saw what was taken.
What: Contacts who see a wish can reserve it and undo it. Others see that it is taken.
Note: The owner gets no sign of it, also not from an error. Check 19 and 20 guard that.

Closes #16
```

- 3 to 8 lines of plain text. Why is the reason, not a repeat of the title. What is behaviour, not a list of files
- Note is for what would surprise someone later: a limit, a migration, a skipped stage (`Skipped stage: <which, and why>`), a new development build. Nothing surprising: leave it out
- No checklists, headings or `<!-- -->` hints. No `Co-Authored-By` trailer or other footer (`wish-git-commit`)
- An AC is not done: `Part of #<number>` instead of `Closes #<number>`, so the issue stays open

**2. The PR report, `report.md`**, is one comment with everything else:

```markdown
<!-- wish-report -->
## PR report
Commit: <full sha> | Level: <docs / normal / risky>

### What changed
<database, Edge Functions, data layer, UI, tests, native: only the ones touched>
### Acceptance criteria
- [x] AC1: <how it was verified>
- [ ] AC2: <why not>
### Manual test steps
1. <step, and who it is run as>. Not tried on a phone yet: say "not tested on a phone"
### Tradeoffs
### Validation
<each check with its count, or "not run: why">
### Reviews
<each finding in one line and what happened to it. Which guards were broken and caught>
```

The repo is public: no exploit details, paths from the home folder or personal data. Read both texts through, then:

```bash
gh pr create --repo "$REPO" --base main --title "(MODEL_NAME) <type> [WISH-<N>] <description>" --body-file "<stage folder>/pr.md"
gh pr comment <number> --repo "$REPO" --body-file "<stage folder>/report.md"
gh pr view <number> --repo "$REPO" --json title,body,headRefOid
```

- Title: the commit convention, where type is the main commit type. At most 65 characters, because GitHub adds ` (#<n>)` when it squashes. It says what the change does: "Reserve and unreserve a wish", not "Reservation updates"
- The PR read back must match `pr.md` exactly, with no added footer
- The PR is already open: update its description and edit the report comment that starts with `<!-- wish-report -->`, don't add a second
- Throwaway and work-in-progress commits on the branch are fine: they never reach `main`
- Show the PR URL to the developer

---

## Step 7 — After the PR is open

- **Migration:** it reaches the project before the merge (`CLAUDE.md` § Workflow). Claude never runs a command against the linked project, not even a read-only one: it prints each command for the developer to run in their own terminal and paste back, with these instructions:
  1. "Run `npx supabase db push --remote --dry-run` and paste the output." It must list only this branch's migrations; if it lists anything else, stop. Tell the developer to keep `--remote`: without it, Supabase CLI v3 targets the local stack, not the project
  2. With the developer's yes: "Run `npx supabase db push --remote` and answer yes at its prompt." CLI v3 asks before it applies anything and defaults to No, so pressing Enter applies nothing
  3. `npx supabase gen types typescript --remote > src/lib/supabase/types.ts && npx prettier --write src/lib/supabase/types.ts`; Claude runs `git diff src/lib/supabase/types.ts`, and commits and pushes a diff
  4. If tables, policies or functions changed: the developer runs `supabase/tests/rls_test.sql` in the SQL Editor; the result goes in the PR report's Validation section
- **Edge Function:** the developer deploys it (`npx supabase functions deploy <name>`) before the merge when the code on `main` will call it, and after the merge otherwise. New secrets: the developer sets them (`npx supabase secrets set …`)
- **Native change:** the developer builds and installs a new development build before testing (`eas build --profile development --platform android`)
- Wait for CI before merging
- The developer merges with **Squash and merge**, the only merge button the repo allows, or tells Claude to (`CLAUDE.md` § Merging). If the title or description changed during review, check them once more before the merge, since they become the commit on `main`
- Always ask (not for `wish/epic-<N>-review`; in a rush, once for all its tickets at the end): "Tick AC1–AC<n> on #<number> now that the PR covers them?" Tick them only after a yes, and only the ACs the PR report marks `- [x]`, step by step through a file in the scratchpad directory, never in the repo:
  1. Save the current body: `gh issue view <number> --repo "$REPO" --json body -q .body > "<scratchpad>/body<number>.md"`
  2. Copy it to `<scratchpad>/new<number>.md` and change only the verified items from `- [ ]` to `- [x]`. Leave every other line, including `Source: TICKETS.md`, as it is
  3. Compare the two files, then: `gh issue edit <number> --repo "$REPO" --body-file "<scratchpad>/new<number>.md"`
  4. Say which ACs were ticked

  If the answer is no, say that `/wish-review-pr` ticks them when it approves.

---

## Completion checks

- [ ] Branch is not `main` and follows `wish/WISH-<N>-...` (or `wish/epic-<N>-review`)
- [ ] check-english, lint, tsc, test and build pass. RLS and Deno tests passed or noted for CI
- [ ] A new migration is applied with the developer's yes, the types are compared, and the SQL Editor RLS run is in the PR when needed
- [ ] The reports for its level cover this commit, or the same patch
- [ ] Rebased on `origin/main` without conflicts, a stacked branch with `--onto` and its Base
- [ ] Files staged by name, commits follow the format, no `--no-verify`
- [ ] Push succeeded, no force-push
- [ ] PR to `main` with the squash message as its description and `Closes #<number>` (not for `wish/epic-<N>-review`)
- [ ] The PR report is posted as one comment
- [ ] PR title follows the commit convention in at most 65 characters, and the description is Why, What and Note in 3 to 8 lines, with no `<!-- -->` hints
- [ ] PR URL shown
- [ ] Asked whether to tick the issue's ACs (not for `wish/epic-<N>-review`)

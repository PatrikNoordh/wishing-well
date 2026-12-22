---
name: wish-prepush-review
description: "Stage 4, for risky Wishing Well changes: a fresh, read-only session tries to break the exact commits about to be pushed, as a stranger, a former contact, a blocked person and the owner looking for reservations. Attacks run in a temporary copy and a throwaway database. Use before pushing changes to the schema, RLS, auth, sharing, reservations, photos, Edge Functions or AI, or when asked for a pre-push review."
argument-hint: "WISH-<N>, optionally 'base <commit>' for a stacked branch"
allowed-tools: Bash(gh issue view *), Bash(gh issue list *), Bash(git status *), Bash(git diff *), Bash(git log *), Bash(git show *), Bash(git rev-parse *), Bash(git merge-base *), Bash(git branch --show-current), Bash(git ls-files *), Bash(git fetch -q origin), Bash(grep -rn *), Bash(bash supabase/tests/run_local.sh), Read, Glob, Grep
---

# Pre-push review — Wishing Well

Input: `$ARGUMENTS`

`wish-review-pr` asked if the change is right. **Your job is to break it.** If this conversation built or reviewed the change, stop and ask for a new session. A fresh subagent has done neither and counts as one.

**Read-only on the repo**, apart from the report. Experiments run in a temporary copy (`CLAUDE.md` § Temporary copy) with made-up people. Never the Supabase project, never a real shop, never a real person's data.

## Step 1 — What is being pushed

```bash
git status --short --branch
git rev-parse HEAD
git log --oneline <base>..HEAD
git diff <base>...HEAD
```

`<base>` is the commit in the input, otherwise `origin/main`. Uncommitted work: stop, the verdict covers one commit. Read the issue, and `pr.md` and `report.md` in the stage folder. Don't read the other reports until Step 4. If a `prepush.md` exists, this is the next round: check that each of its findings is closed, then attack the fix and whatever reads what it changed.

## Step 2 — What does the change protect?

Name it: a reservation, a list's name, a wish's audience, a photo, a session, a code. For each one, list everything that **writes** it and everything that **reads** it, in migrations, Edge Functions, `src/lib/api/`, hooks and caches.

## Step 3 — Attack

Try each one that can really be reached:

| Attack | Examples |
|---|---|
| **The owner looks for a reservation** | A row, count, sort order, error or timing that differs. Trying to reserve their own wish. A cache left by another account on the same phone |
| **The wrong person** | Stranger, former contact, blocked, a contact who sees the list but not the wish, someone with an old link, `anon` |
| **Old state** | A share taken back, a contact ended or a wish deleted while a screen is open. A used or expired invite. A link replaced by a new one |
| **Twice, or at once** | Double tap, retry after a timeout, two people reserving, two phones |
| **Halfway** | The upload works and the row fails, or the other way round. The app is killed between them |
| **Straight to the API** | Sending `owner_id` or `reserved_by`. Columns the app never sends. Another person's folder in `wish-images` |
| **URLs** (security rule 10) | `http`, IP literals, `localhost`, private ranges, a redirect into one, an endless or huge page |
| **Instructions in data** | Text in a photo or on a page that tells the AI what to answer |
| **Migrations** | On an empty and on a filled database, and with the code on `main` still running against it |
| **The valid case** | Does the new guard stop something that should work? |

Prove each break by running it: SQL in the throwaway database as that person, a Jest or Deno test in the copy. A finding needs a path that can be reached; without one it is a question.

Break guards on purpose only in code changed after the `Commit:` in `self-review.md`. Without that report, or if its commit is not part of `HEAD`, break every guard the change adds or touches.

## Step 4 — Claims

- Every claim in `pr.md` and `report.md`: true, false or not proven on this commit. An AC ticked without proof is a finding
- Now read `self-review.md` and `review.md`. Something marked as proven that did not hold is a finding, and so is a guard missing from "Broke on purpose"

## Step 5 — Report

Save as `prepush.md` in the stage folder, delete the temporary copy, and check that `git status --short` prints the same as in Step 1.

```markdown
## Pre-push review of WISH-<N>: <branch>, round <n>
Reviewed: <full sha>
Verdict: ✅ GO / ❌ FIX FIRST

### Findings
🔴 / 🟡 <one line> (sure / likely)
- Where, trigger, effect, evidence, suggested fix
<Or "none". From round 2: each earlier finding, closed or not>

### Attacks that held
| Attack | Result | Run or read |
|---|---|---|
### Not tried, and why
```

🔴 always means FIX FIRST. A way for the owner to learn about a reservation, or for someone to see what was not shared with them, is always 🔴. The repo is public, so an exploit goes in this report only, never in an issue or the PR.

Next: GO → `/wish-git-ship`. FIX FIRST → `/wish-self-review`, then a new round here.

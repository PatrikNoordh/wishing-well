---
name: wish-self-review
description: "Stage 3 for Wishing Well: check and fix the fresh review's findings, compare before and after for each person who can reach the data, break every new or touched guard on purpose to test the tests, and draft the squash message and PR report. Use after wish-review-pr (or straight after wish-implement-ticket for docs), or when asked to self-review."
argument-hint: "WISH-<N>, or nothing for the current branch"
---

# Self-review and fixes — Wishing Well

Ticket: `$ARGUMENTS`. Be as strict as someone who has never seen the code. Nothing is pushed here.

How much to do depends on the level (`CLAUDE.md` § Stages): **docs** Steps 1, 5 and 6. **Normal and risky** all of them.

`<base>` is the ticket's Base in `.wish/rush.md` for a stacked branch, otherwise `origin/main`.

## Step 1 — Start

```bash
git status --short --branch
git diff <base>...HEAD --stat
```

Commit finished work first (`wish-git-commit`). Read `review.md` in the stage folder, or the report in this conversation. A normal or risky change without one: run `/wish-review-pr` in a fresh agent or session first. After a pre-push review, the findings are in `prepush.md`.

## Step 2 — The findings

Each finding is a claim to check, not a fact:

- **Holds, 🔴 or a real bug:** write a failing test, fix it, run the area's tests
- **Holds, small:** fix it if that is quick, otherwise one line in `TICKETS.md` § Found while reviewing PRs
- **Does not hold:** drop it, with one line why
- A defect this change causes is fixed here. It is never "rare" or "for later"

Then read the whole diff yourself. The review does not replace that.

## Step 3 — Before and after

For every rule about who sees or changes something that the change adds or alters, one row per person who can reach it: owner, contact who sees it, contact who does not, stranger, blocked, someone who opened the link.

| Rule | Person or state | Before | After | Asked for by | Test |
|---|---|---|---|---|---|

A difference the ticket does not ask for is a finding. A row without a test gets one, or says how it was checked. Nothing about access changed: say so in one line and go on.

## Step 4 — Break it on purpose

In a temporary copy (`CLAUDE.md` § Temporary copy), never in the working tree. Break **every guard the change adds or touches**: each policy, grant, check constraint, trigger, zod schema, limit, or line that refuses, hides or filters something.

1. Say the change and which test should fail
2. Make it in the copy and run the tests
3. Nothing fails: a test is missing, or the line is not needed. Fix it now

Code that changes after this step gets its guards broken too, before Step 6. No guard in the diff: say so.

## Step 5 — Run everything

`CLAUDE.md` § Checks, with counts. After a later round, repeat Steps 2 to 5 only for what the fix touched and whatever reads it.

Then write `pr.md` (the squash message) and `report.md` (the PR report) in the stage folder, as in `wish-git-ship` Step 6. Only claims that were run on this code. Fix any doc the change made wrong, and commit.

## Step 6 — Report

Save as `self-review.md` in the stage folder. Findings and proof only:

```markdown
## Self-review of WISH-<N>: <branch>
Commit: <full sha> | Level: <docs / normal / risky>

### Found and fixed
<finding: fixed, left in TICKETS.md, or dropped and why. Or "none">
### Before and after
<the table, or "access unchanged">
### Broke on purpose
| Guard | Change | What failed (name the test) |
|---|---|---|
### Checks
<counts>
### Open
<not tested, or only the developer can do>
```

Next: **risky** → `/wish-prepush-review WISH-<N>` in a new session or fresh agent. **Docs and normal** → `/wish-git-ship`. In a rush: stop here, the rush goes on by itself.

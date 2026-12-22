---
name: wish-status
description: "Wrap up a Wishing Well session: write what really happened in docs/journal.md and correct docs that no longer match. Use at the end of a session or a rush, or when asked to 'update status', 'write down where we are' or 'wrap up'."
argument-hint: "Optional: anything that cannot be seen in the repo, e.g. 'tested on the phone, the camera works'"
---

# Wrap up — Wishing Well

Extra notes: `$ARGUMENTS`

Status lives in GitHub Issues, so there is no status file. This writes the story and fixes what is stale.

## Step 1 — Collect

This conversation, `.wish/rush.md`, `git status --short`, `git log --oneline origin/main..HEAD`, the PRs merged since the newest journal entry, and that entry. Only facts: something written but not tested is "written, not tested".

## Step 2 — `docs/journal.md`

One entry at the top, in the format at the top of the file, **only** if something was learned or decided, or went wrong. A rush gets one entry for all its tickets, not one each. Already an entry for the same day and topic: update that one. Never rewrite older entries.

The repo is public: no real names of family or friends, no private details.

## Step 3 — Docs that are now wrong

- `README.md` § Status and § Run locally
- `docs/ui-spec.md`, `docs/architecture.md` and `docs/data-safety.md`, only where the session changed what they describe
- A decision that is hard to undo and has no record in `docs/decisions/`: write it if the developer clearly decided it, otherwise list it as a question

## Step 4 — Show

Show the diff. Commit it as `docs` on the current ticket or rush branch when there is one (`wish-git-commit`). On `main`, leave it uncommitted and say so. Don't push.

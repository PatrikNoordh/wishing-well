---
name: wish-start
description: "Start a Wishing Well session: read the branch, the open tickets and PRs, the rush log and the journal, then say where things stand and what's next. Use at the start of a session, or when asked 'where were we', 'what's next' or 'catch me up'."
argument-hint: "Optional: ticket to focus on, e.g. WISH-6"
allowed-tools: Bash(git status *), Bash(git log *), Bash(git branch *), Bash(git fetch -q origin), Bash(gh issue list *), Bash(gh issue view *), Bash(gh pr list *), Bash(gh pr checks *), Read, Glob, Grep
---

# Start a session — Wishing Well

Read-only. Change nothing and start no work. Focus, if given: `$ARGUMENTS`

## Step 1 — Read

Side by side:

```bash
git fetch -q origin; git status --short --branch
git log --oneline -10
gh issue list --state open --limit 100 --json number,title,milestone
gh pr list --state open --json number,title,headRefName,statusCheckRollup
```

Also `.wish/rush.md` if it exists, and the newest entry in `docs/journal.md`. On a ticket branch, the reports in the stage folder (`CLAUDE.md` § Stages) show which stage is next.

The next ticket is the one in the argument, else the current branch's, else an open PR's, else the lowest open WISH number that nothing blocks.

## Step 2 — Compare

Point out where they disagree: a merged branch with an open issue, work that is committed but not pushed, uncommitted work, a rush that stopped halfway, a "Next" in the journal that is already done.

## Step 3 — Answer

At most 12 lines:

```
**Now:** <branch, uncommitted work, open PR and its CI>
**Last:** <one line>
**Next:** WISH-<N> <title>: <the first concrete step>
**Needs you:** <steps only the developer can do, or "nothing">
**Out of date:** <or leave out>
```

End with one recommendation, not a menu: usually `/wish-rush`, or the one thing that has to be done before it.

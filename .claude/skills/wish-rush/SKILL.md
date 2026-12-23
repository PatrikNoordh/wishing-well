---
name: wish-rush
description: "Build as many Wishing Well tickets as possible in a row without stopping: each one built, reviewed by a fresh agent, fixed and committed on its own branch, stacked on the one before. Starts with a worked-out plan the developer approves, and ends with one question: ship them all? Use when asked to rush, 'build as much as you can', 'keep going', 'build the whole epic' or 'build WISH-4 to WISH-8'."
argument-hint: "Nothing for the next tickets (frontend first), or a range (WISH-4 to WISH-8), a number (3), 'epic 2', 'backend', 'plan' for only the plan, or 'ship'"
---

# Rush: build ticket after ticket

The developer approves a plan, then gets one answer at the end. Everything in between runs by itself. Follow `CLAUDE.md`, above all § Stages and § Working on your own.

The argument is: `$ARGUMENTS`

| Argument | Builds |
|---|---|
| nothing | The next open tickets, until something stops the rush, at most **6**. Frontend first (below) as long as the app runs on mock data, otherwise WISH order |
| `backend` | The next tickets in WISH order, the backend included |
| `3`, `WISH-4 to WISH-8`, `epic 2` | Exactly those. A named range or epic may pass 6 |
| `plan` | Nothing. Steps 1 and 2 only |
| `ship` | Nothing new. Goes to § Ship with what `.wish/rush.md` lists as ready |

Nothing is pushed, merged or posted while building. That is § Ship, after a yes.

## Frontend first

Until the app talks to Supabase (`src/lib/supabase/client.ts` does not exist), a rush builds everything that can be seen and tried on mock data, so the whole app can be felt on a phone before the backend is connected.

1. **WISH-4, WISH-5 and WISH-30 to WISH-32 first.** They make the building blocks, the mock store, and every screen with the tab layout the rest stands on.
2. **Then the screen part of later tickets,** in WISH order: each AC that can be built and tried on the mock store. Skip what WISH-5 and WISH-30 to WISH-32 already did.
3. **Left for `backend`:** the Supabase project and types (WISH-6), real sign-in (WISH-7), Edge Functions (WISH-10, 18, 22, 23), uploads and signed URLs in WISH-14, and everything measured with the real AI. Tickets with nothing to build on mock data are skipped, not parked.

What keeps the later switch cheap:

- Screens use hooks, and hooks use `src/lib/api/`. The mock lives behind those functions and nowhere else, so connecting the backend changes no screen
- Mock functions have the names, fields and limits of the schema in `supabase/migrations/`, and fail with the codes in `docs/error-codes.md`
- The mock store follows the sharing model: each made-up person sees exactly what RLS would show them, and the owner never sees a reservation. Mock data proves how a screen behaves, never that the data is safe
- No mock sign-in or made-up data in a build for the family's phones

**A ticket built halfway stays open.** Its branch ends in `-ui`, its PR says `Part of #<number>`, and an AC is ticked only when connecting the backend cannot change it. The others are listed in the rush log as "UI done, backend left".

---

## Step 1 — Preflight

The developer is still here now and may not be later, so find everything that could stop the rush **before** starting. Run these side by side:

```bash
git status --short --branch
git fetch -q origin && git log --oneline HEAD..origin/main
gh issue list --state open --limit 200 --json number,title,body,milestone
gh pr list --state open --json number,title,headRefName,headRefOid
pg_isready
docker info --format '{{.ServerVersion}}'
cat .wish/rush.md
```

| Found | Do |
|---|---|
| `.wish/rush.md` with unfinished tickets | Continue that rush (§ Continue), don't start a second one |
| Uncommitted work | Ask what to do with it. Never stash, commit or discard it on your own |
| `pg_isready` fails, and a ticket touches `supabase/` | Ask the developer to start Postgres. Without it no RLS test runs, and such a ticket is not reviewed as safe |
| Docker is down, and a ticket needs the local Supabase stack | Ask the developer to start Docker |
| `origin/main` cannot be fetched or `gh` is signed out | Ask the developer to fix it |

---

## Step 2 — The plan

Nothing is built before the developer has said yes to a plan. It is worked out from the real tickets, spec, schema, design system and code, not from ticket titles. Change no code while planning.

If `.wish/plan.md` already has a yes for these tickets and `main` has not changed what it builds on, go straight to Step 3.

**Work out:**

- **Tickets.** One step is one ticket that can be closed. Over about 400 changed lines or three screens, or a mix of frontend that can be built now and backend that cannot: propose to split it. Work the plan needs without a ticket: propose a new one. Show each change in the plan, and account for every AC that moves, so none is lost
- **Order.** What each step needs from an earlier one: a component, a function, a table, a layout file two steps both change
- **Packages.** Every package the whole rush needs, and which ticket approves it. Check that it has a version for this Expo SDK (`node_modules/expo/bundledNativeModules.json`) and that all of them resolve together, with `npm install --package-lock-only --ignore-scripts` in a scratch copy of `package.json` and the lock file. Native ones are added together in the first step, so the developer makes **one** new build
- **Gaps.** What the spec, the design system or the schema does not answer. Decide the small ones, ask about the rest
- **Proof.** For each step, which ACs it finishes, how that is shown, and which ACs only the developer can prove
- **Risks.** What could go wrong, and what the plan does about it. Try out what can be tried now; mark the rest "not checked"

**Write it** to `.wish/plan.md`: the goal, a table of steps (ticket, what you get, done when, level), the ticket changes, the packages, the risks, what the developer does, what was decided for them, and what comes after this rush.

**Show** a short version in the chat with a link to the file, and end with one question: start? Everything there is to ask goes in the same message. A yes covers exactly this plan, its packages and ticket changes included. Write it in the file with the date. Then make the ticket changes, new ones through `/wish-create-ticket`, and update `TICKETS.md` in the first step. Nothing changes on GitHub before the yes. A change that adds a package, a ticket or a schema change needs a new yes; the order and small choices do not.

- **Order:** § Frontend first or WISH order, but a ticket never comes before one it depends on (`Depends on:` in the issue, or a file or table an earlier ticket creates).
- **"Only you can do"** (creating the Supabase project, `db push`, EAS builds, testing on a real phone, provider keys) does not stop a ticket. Everything around it is built, and it goes on the list in Step 5.
- An epic border does not stop the rush. The epic's checkpoint is listed as waiting for the developer.

---

## Step 3 — One ticket at a time

Steps of the plan run **one after another**, never two at once: they share one working folder.

**Branch.** The first ticket starts from `origin/main`, or, when the ticket before it is finished but not merged, from the tip of that branch. Every later ticket starts from the tip of the ticket before it:

```bash
git switch -c wish/WISH-<N>-short-description <base> --no-track
```

Write the full commit it started from in `.wish/rush.md` as its **Base**. § Ship cannot move the branch onto `main` without it.

**Build.** Start a new agent (the Agent tool, `subagent_type: "general-purpose"`, `model` set to the builder model in `CLAUDE.md` § Stages), so each ticket gets a clean head and this session stays short:

```
You are building one ticket in the repository at <repo root>, on the branch <branch>, which is already
checked out. Invoke the Skill tool with skill "wish-implement-ticket" and args "WISH-<N> rush", and follow
it to the end. Your step is number <n> in .wish/plan.md: build that and nothing more. <Frontend first: build only the ACs <list>, on the mock store, as in wish-rush § Frontend first.> Earlier tickets in this rush are already on this branch: build on them, don't redo them.
You cannot ask the user anything. Answer with: the full commit, the level, each AC as done or not done,
what only the developer can do, and what stopped you, if anything.
```

**Review.** Run the stages for the level (`CLAUDE.md` § Stages):

1. **Normal and risky:** a new agent runs `/wish-review-pr WISH-<N>` (§ Reviewers).
2. **All:** the build agent runs `/wish-self-review WISH-<N>`, reached with SendMessage because it knows the code. If it is gone, a new agent on the builder model does it.
3. **Risky:** a new agent runs `/wish-prepush-review WISH-<N>`. ❌ FIX FIRST: back to 2 with its findings, then one more round in a **new** agent. At most **two** rounds.

Work out the level from the diff after every step, not from memory. A fix that raises it adds the stages of the new level.

**Close it.** Check for yourself, don't take the agent's word for it: `git status --short` is empty, `HEAD` is the commit in the last report, and the last report has no open 🔴. Then update `.wish/rush.md` and start the next ticket. At most one status line to the developer per ticket.

---

## Reviewers

A reviewer is always a **new** agent: `subagent_type: "general-purpose"`, `model` set to the reviewer model in `CLAUDE.md` § Stages. Never a fork, and never a message to an earlier reviewer. The prompt is this and nothing more, so it learns nothing from the build:

```
You are a fresh reviewer of the repository at <repo root>. Invoke the Skill tool with skill
"<wish-review-pr or wish-prepush-review>" and args "WISH-<N> base <full Base commit>", and follow it to
the end. You cannot ask the user anything: put questions in the report. Change nothing in the repository
except the report file. Answer with the verdict, the full commit and one line per finding.
```

- Note the branch, `HEAD` and `git status --short` before, and change nothing meanwhile. If they differ afterwards, stop: another session may be using the folder.
- The report must be in the ticket's stage folder and name `HEAD`. If not, start one more new agent. If that fails too, park the ticket.
- Never write or edit a reviewer's report.

---

## Step 4 — When something is in the way

The rush keeps going whenever that is safe. Choose the first row that fits:

| Problem | Do |
|---|---|
| Unclear, but the spec, the issue or the code answers it | Go on. Nothing to report |
| Unclear, nothing answers it, easy to change later | Take the simplest option that fits, and list it under "Decided myself" |
| An AC only the developer can do | Build around it, leave the AC open, list it under "Needs you" |
| A dependency or native module that neither the ticket nor the approved plan names | Solve it without. If that is impossible, **park** |
| A schema, RLS or grant change the ticket does not ask for | **Park** |
| It would break a security rule | **Park**. Never find a way around it |
| Checks that still fail after three honest attempts, or a second ❌ FIX FIRST | **Park** |

**Park:** commit what works, write in `.wish/rush.md` what stopped it and the one question, and go on with the next ticket that does not depend on it. That ticket starts from the last **finished** branch, so nothing parked ends up in the stack.

**Stop the whole rush** only when every ticket left depends on a parked one, when uncommitted work appears that the rush did not make, or when the branch was switched by someone else. Send a push notification if that is available.

Never, however much time it would save: skip a stage, weaken or delete a test to get it green, use `--no-verify`, or run anything against the Supabase project or EAS.

---

## The rush log

`.wish/rush.md` is on disk so a rush survives a restart, a usage limit or a compacted conversation. Update it after every step, not only at the end:

```markdown
# Rush, started <date>
Tickets: WISH-<a> to WISH-<b>

| Ticket | Branch | Base | Tip | Level | State |
|---|---|---|---|---|---|
| WISH-4 | wish/WISH-4-… | <full sha> | <full sha> | normal | building / reviewing / ready / parked: <why> / shipped: PR <n> |

## Needs you
- WISH-<N>: <what, with the exact command>
## Decided myself
- WISH-<N>: <choice, and why>
## Try on the phone
- WISH-<N>: <step, and who it is run as>
```

### Continue

Run `/wish-rush` again after any stop. Read the log and compare it with the branches: git is right when they disagree. Go on with the first ticket that is not `ready`, `parked` or `shipped`, from the stage its reports show. An answer the developer gave in the chat is written in the log, and never asked again.

---

## Step 5 — The one message at the end

Short enough to read on a phone:

```
**Rush: <n> tickets ready, <n> parked.** Nothing is pushed.

- **WISH-4** <title>: <what you can do now, in one sentence>
- …

Parked: <ticket: why, and the question. Leave out if none>
Needs you: <each step with its command, or "nothing">
Decided myself: <the choices worth knowing about, or "nothing">
Not tested: <phone, emulator, or the project>

Ship WISH-4, WISH-5 and WISH-6: push, open the PRs, and squash-merge each one when CI is green?
```

Name every ticket in the question, because the yes covers exactly those. The phone steps are in the log; offer the list, don't paste it.

---

## Ship

Only after the developer's own yes in the chat to the question above, or their own `/wish-rush ship`. `ship` without a list in this conversation: show the tickets and ask the question first. "Only push", or "don't merge", is followed to the letter.

Bottom of the stack first, one ticket completely done before the next one starts:

1. Run `/wish-git-ship WISH-<N>`. It moves the branch onto `main` (its § Stacked branches), checks, pushes and opens the PR.
2. Wait for CI in the background: `gh pr checks <PR number> --watch --fail-fast`.
3. **A migration:** stop before the merge and hand over the commands in `wish-git-ship` Step 7. Go on when the developer has pasted the result.
4. Read the title and description once more: they are what stays on `main`. Merge as `CLAUDE.md` § Merging says, read back `git log -1 origin/main`, then mark it `shipped` in the log and take the next one.

Red CI: fix it on the branch when the cause is plain, run the self-review for the fix, and push again. A conflict, a changed patch after the rebase, or a second red run: stop there. What is above it in the stack waits too.

At the end: which PRs merged, what is left, what needs the developer, and whether a new development build is needed.

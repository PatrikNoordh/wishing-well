---
name: wish-explain
description: "Explain a Wishing Well ticket before it is built, or a change afterwards, hands-on and in plain words. Only when asked, e.g. 'explain WISH-13', 'explain this change' or 'quiz me'. Never part of the build flow."
argument-hint: "WISH-<N>, or 'diff' for the current branch, optionally 'quiz'"
allowed-tools: Bash(gh issue view *), Bash(gh issue list *), Bash(git diff *), Bash(git log *), Bash(git show *), Bash(git branch --show-current), Bash(git merge-base *), Read, Glob, Grep
---

# Explain — Wishing Well

Input: `$ARGUMENTS`. The one place where teaching is wanted. Read-only.

Answer in the language the developer writes in. Plain words, short answers, and explain a technical word the first time. Every claim about the code links to a `file:line` read now; anything else says "my reasoning". Examples use made-up people.

## A ticket, before it is built

1. **Story:** what the owner or a contact does, and what happens today
2. **Before and after:** a small table
3. **Where it plugs in:** the files and tables, and why there
4. **The work, in order,** with the trap next to the step where it bites
5. **Each AC,** and how it will be proven

## A change, after it is built

3 to 6 stops that follow what the person does in the app, not the files. One stop at a time:

```
### Stop <k> of <n>: <what we look at>
**Do:** <exact taps or command, and what should be seen>
**The code behind it:** <3 to 5 links, one line each>
**What if:** <what would happen if this line were gone?>
```

Wait for the answer, then give the right one in a line or two.

## Quiz

4 or 5 questions, one at a time, the kind a strict reviewer or a teacher would ask: who can see this row and what stops the others, which test fails if this line is removed, how the owner could find out about a reservation. Say what was right, what was missing, and which file to read.

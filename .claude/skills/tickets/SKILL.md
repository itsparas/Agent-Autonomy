---
name: tickets
description: "Pull all \"To Do\" tasks from the App Suite board and run a developer agent per task sequentially (one at a time) — each resolves the task's target repo (Repo: frontend|admin|backend), marks the task In Progress, branches off latest dev, codes, tests, rebases, and opens a PR (moving the task to In Review). Developer agents NEVER merge (the /review skill does) and NEVER ask in the terminal — questions go on the task via the Blocked state."
model: opus
---

# /tickets — ticket orchestration

## ⛔ RULE #0 — YOU HAVE NO TERMINAL. NEVER ASK THE HUMAN INTERACTIVELY.
This runs unattended. The human watches the **board**, not the terminal. The ONLY way to reach a
human is to add a **comment** on the task with your question and set status to Blocked
(`agent-autonomy/board.json → statusKeys.blocked`), then move on. **Never modify the original
task description.** Applies to unclear scope, ambiguous requirements, a missing/unknown `Repo:`
tag, and DO-NOT-TOUCH cascades. (Commit+push WIP first if you have edits.)

**The full procedure lives in `agent-autonomy/tickets-orchestration.md`.** Read that file now and
follow it exactly — it is the source of truth. It loads board constants from
`agent-autonomy/board.json` and per-repo config from `agent-autonomy/repos.json`. If those files
are missing, the autonomy folder wasn't copied into this workspace — stop and tell the user.

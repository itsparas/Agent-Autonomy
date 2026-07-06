---
name: review
description: Pull all open PRs into each repo's dev branch (frontend/admin/backend) and run a review agent per PR sequentially (one at a time) — each judges the work against the ticket's acceptance criteria, diff quality, and the repo's merge gate (Vercel CI for frontend, clean DoD for admin/backend), then either merges the PR + marks the ticket Done, or comments and moves the ticket back to To Do for rework. Review agents are the only mergers. Use after a /tickets run.
model: opus
---

# /review — PR review orchestration

**The full procedure lives in `agent-autonomy/review-orchestration.md`.** Read that file now and
follow it exactly — it is the source of truth. It loads board constants from
`agent-autonomy/board.json` and loops over repos from `agent-autonomy/repos.json` (using each
repo's `mergeGate` and `sensitivePaths`). If those files are missing, the autonomy folder wasn't
copied into this workspace — stop and tell the user.

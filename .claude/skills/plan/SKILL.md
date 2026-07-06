---
name: plan
description: "Take a raw idea, research the codebase (across the frontend/admin/backend repos) and web if needed, surface findings, confirm with the human, then create board-ready tickets in the To Do column (each tagged Repo: frontend|admin|backend) that /tickets will pick up. This is the ONE skill allowed to ask the human interactively — it runs attended, not in a loop."
model: opus
---

# /plan — idea → board tickets

**The full procedure lives in `agent-autonomy/plan-orchestration.md`.** Read it now and follow it
exactly. It loads board constants from `agent-autonomy/board.json` and the repo registry from
`agent-autonomy/repos.json`. If those files are missing, stop and tell the user.

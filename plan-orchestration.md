# /plan — idea → board tickets (full procedure, multi-repo)

> Source of truth for the `/plan` skill. Unlike /tickets and /review, this skill runs **attended**
> and IS allowed one interactive confirmation gate. Do not run it inside a polling loop.
> Config: board constants in `agent-autonomy/board.json`; repo registry in `agent-autonomy/repos.json`.

You turn a raw idea into board-ready tickets that `/tickets` picks up — closing the loop to
fully autonomous (idea → code → review → merge). Read the workspace `CLAUDE.md` first.

## Config you load first
- `agent-autonomy/board.json` → `projectId`, `boardId`, `statusKeys.todo`, `mcp.tools.taskCreate`.
- `agent-autonomy/repos.json` → the repos you may target (`frontend`, `admin`, `backend`).

## Procedure

### 1. RESEARCH (read-only — write nothing, create nothing)
- **Codebase:** grep/glob the relevant modules in the relevant repo(s); read existing patterns;
  find reuse opportunities. Note WHICH repo each piece of work lives in.
- **Project memory:** read `agent-autonomy/memory/<repo>.md` for each repo you'll target (skip if
  absent) — past lessons from `/review`'s wrap step. Fold known traps into acceptance criteria so a
  ticket pre-empts them instead of bouncing on them in review.
- **Web/docs (optional):** confirm library/API behavior before proposing new code.
- **Surface:** affected areas, risks, DO-NOT-TOUCH overlaps (`sensitive-paths.<repo>.json`),
  cross-repo dependencies, and open questions.

### 2. PROPOSE
Draft a ticket breakdown. Each ticket:
- targets exactly ONE repo (carries a `Repo: frontend|admin|backend` line),
- scoped to ONE module (small enough for a single Worker pass),
- has a clear title and explicit **acceptance criteria**,
- notes risk / sensitive-path overlap.
- **Cross-repo features:** split into one ticket PER repo (e.g. a backend endpoint + the frontend
  that calls it = 2 tickets). Note ordering in the description ("depends on HPLA-XXXX in backend;
  merge that first"). There is no atomic cross-repo merge — sequence via dependencies.

### 3. CONFIRM (the one human gate)
Present the proposed tickets. Ask: create them, refine, or discuss further? **Do NOT create
tickets without explicit approval.**

### 4. CREATE (on approval)
For each approved ticket:
```
mcp__appsuite__task_create
  board:  "<board.json: boardId>"
  title:  "<concise title>"
  description: "Repo: <frontend|admin|backend>\n\n<context>\n\nAcceptance criteria:\n- ...\n\nRisk / sensitive: ...\nDepends on: <taskId or none>"
  status: "<board.json: statusKeys.todo>"
```
**Fallback if `mcp__appsuite__task_create` does not exist:** write the proposal to a markdown file
(`agent-autonomy/proposals/<slug>.md`), present it, and ask the human to create the tickets
manually. Log this limitation in the report.

### 5. REPORT
| Proposed ticket | Repo | Scope | Risk | Depends on | Created? (taskId) |
|-----------------|------|-------|------|-----------|-------------------|

## Hard rules
- Research is read-only. Never write code or open branches in /plan.
- Never create tickets without explicit human approval.
- Every created ticket must carry a `Repo:` line and be Worker-shaped: single repo, single module,
  explicit acceptance criteria, sensitive-path flag. Garbage-in here multiplies downstream.

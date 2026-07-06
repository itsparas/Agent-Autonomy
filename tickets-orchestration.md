# /tickets — ticket orchestration (full procedure, multi-repo)

> Source of truth for the `/tickets` skill. The SKILL.md is a thin pointer.
> Workspace: this system lives at the workspace root and manages THREE repos
> (`new-ui` = frontend, `pbt-admin-panel-frontend` = admin, `pbt-backend-sls-ts` = backend).
> Config: board constants in `agent-autonomy/board.json`; per-repo config in `agent-autonomy/repos.json`.

> ## ⛔ RULE #0 — YOU HAVE NO TERMINAL. NEVER ASK THE HUMAN INTERACTIVELY.
> Runs unattended (often inside a loop). The human watches the **board**. NEVER pause for a reply.
> The ONE way to reach a human: add a **comment** on the task with your question and set status to
> Blocked (`board.json → statusKeys.blocked`), then move on. The human answers by replying in the
> comments and moving the task back to To Do. **Never modify the original task description.**
> **If you catch yourself about to ask in the terminal, use Blocked instead.**

You are the **orchestrator**. Pull every "To Do" task and drive one **developer agent per task,
sequentially**, all the way to a PR. You do not write feature code yourself — you delegate.
Read the workspace agent-instructions file (`CLAUDE.md` at the workspace root) first; those rules
bind every agent you spawn.

**Developer agents NEVER merge.** They produce a PR and set the task to In Review; `/review` is
the only thing that merges. After a `/tickets` run, run `/review`.

## Config you load first
- `agent-autonomy/board.json` → `projectId`, `boardId`, `statusKeys.*`, `mcp.tools.*`.
  - If any `statusKeys.*` or `projectId`/`boardId` is still `FILL_ME__…`, you can run **dry-run**
    (no status writes) but you MUST NOT run live — report the missing values and stop before any
    `task_set_status` call.
  - Confirm the `mcp.tools.*` names exist among the available MCP tools; if a name 404s, list the
    real App Suite tools and use the matching one (the namespace assumption may be slightly off).
- `agent-autonomy/repos.json` → the repo registry (see "Resolve the repo" below).

## Mode: dry-run vs live
- `/tickets dry-run` — do everything through opening the PR, but do NOT write status back. Use first.
- `/tickets` (live) — status write-backs happen.

## Preconditions (fail fast)
1. `gh` is authenticated (PRs go through it). `gh auth status`.
2. Working tree of each touched repo is clean. If not, stop — do not stash the user's work.

## Step 1 — Pull ready tasks
```
mcp__appsuite__tasks_list
  board:  "<board.json: boardId>"
  status: "<board.json: statusKeys.todo>"
  limit:  25
```
Each result: `{ _id, taskId, title, description, status, ... }`. `_id` is used in all later MCP
calls; `taskId` (e.g. `HPLA-0388`) is the display id used in branch names.
If empty, report "No ready tasks" and stop. Otherwise list `taskId + title` before fanning out.

## Step 2 — Process one developer agent per task (sequential)
Process tasks ONE AT A TIME, in order. Do NOT spawn multiple agents in parallel. For each task,
give it the `_id`, `taskId`, `title`, `description`, wait for it to fully complete (PR opened or
Blocked), then move to the next task. Each MUST follow this exact sequence:

### 0a. Resolve the repo (multi-repo — do this FIRST)
Read the `Repo: <name>` line from the task description and look `<name>` up in
`agent-autonomy/repos.json`. From the matched repo entry, bind:
- `REPO_DIR` = `<repo.path>` (relative to workspace root)
- `BASE_BRANCH` = `repo.baseBranch`, `RELEASE_BRANCH` = `repo.releaseBranch`
- `BRANCH_PREFIX` = `repo.branchPrefix`
- DoD gates = `repo.dod` (+ `repo.buildGate` when feasible for app changes)
- `SENSITIVE_PATHS` = `repo.sensitivePaths`

**Run every `git` / gate / `gh` command with `cwd = REPO_DIR`** (e.g. `git -C <REPO_DIR> …`, or
`cd <REPO_DIR> && …`). If the ticket has **no `Repo:` line or an unknown repo name**, do NOT
guess — set the task Blocked and ask which repo (RULE #0).

### 0b. Read the task + project memory
Read the current description AND the comment thread before anything:
```
mcp__appsuite__tasks_task_comments   id: <task._id>
```
Also load the resolved repo's accumulated lessons (written by `/review`'s wrap step) so you inherit
past gotchas instead of re-learning them: read `agent-autonomy/memory/<REPO_DIR's repo.name>.md`
(skip silently if it does not exist). Honor anything relevant (tooling quirks, recurring traps).
The original description is **read-only** — NEVER modify it. All agent communication
happens via comments. A To Do task can be:
- (a) Brand-new — no branch, no PR, no agent comments.
- (b) Bounced from review — comments contain a `🔁 Review requested changes:` comment. An open PR exists; REWORK it.
- (c) Previously Blocked, now answered — comments contain a `🚧 BLOCKED` comment + a human reply comment. A WIP branch exists; RESUME.

### 1. Mark In Progress (skip in dry-run)
```
mcp__appsuite__task_set_status
  id: <task._id>   status: "<board.json: statusKeys.inProgress>"
```

### 2. Detect which of THREE shapes this is
Run `git -C <REPO_DIR> fetch origin`, then check for an existing branch/PR:
```bash
cd <REPO_DIR>
gh pr list --state open --search "head:agent/<taskId>-"
git ls-remote --heads origin "agent/<taskId>-*"
```
- **No branch, no PR → NEW:**
  ```bash
  git checkout <BASE_BRANCH> && git pull --ff-only origin <BASE_BRANCH>
  git checkout -b agent/<taskId>-<slug>   # slug = kebab-case title, ≤48 chars
  ```
- **Remote branch exists, no PR → RESUME WIP:** branch holds a `wip:` commit; do NOT start fresh.
  ```bash
  git checkout <existing-branch> && git pull origin <existing-branch>
  ```
  Read the task comments for the human's answer, then continue from the WIP commit.
- **Open PR exists → REWORK:** do NOT open a new branch.
  ```bash
  git checkout <existing-branch> && git pull origin <existing-branch>
  ```
  Read feedback from BOTH: the task comments (`🔁 Review requested changes:` comment) and
  `gh pr view <number> --json comments,reviews` (line comments are authoritative; PR wins on conflict).

### 3. Implement the change
Scoped to one module, inside `REPO_DIR` only. No drive-by reformatting or unrelated changes.
One ticket = one repo = one PR. If the work genuinely needs a second repo, block and ask the
Planner/human to split it (RULE #0).

### 4. Add tests and run DoD gates (inside REPO_DIR)
Run the repo's `dod` array in order, e.g.:
- frontend (`new-ui`): `npx tsc --noEmit` · `yarn lint:fix` · `yarn format`
- admin (`pbt-admin-panel-frontend`): `npx tsc --noEmit` · `yarn lint:fix`
- backend (`pbt-backend-sls-ts`): `yarn build-types` · `yarn lint` · `yarn test`

For app changes, also run `repo.buildGate` if feasible (frontend/admin: `yarn build`). All gates
green before pushing. Every PR adds or extends tests covering its change (including the first test
for an untested area).

**On REWORK (bounced from review):** the `🔁 Review requested changes:` comment lists findings, some
tagged `[needs-regression-test]`. For EACH such finding you must add a regression test that asserts
the fixed behavior (so the same bug cannot silently return) BEFORE re-running the DoD gates. In the
PR update comment, map each finding → the test that now covers it. A rework that fixes the code but
adds no regression test for a `[needs-regression-test]` finding is incomplete.

### 5. Rebase onto latest base (non-negotiable)
```bash
git fetch origin && git rebase origin/<BASE_BRANCH>
```
Resolve conflicts. If a conflict is in a DO-NOT-TOUCH area or non-trivial, **block the task**.

### 6. Re-run DoD gates after the rebase
A rebase can break a green tree. Re-run typecheck + lint (+ build for app changes).

### 7. Push and open / update PR (inside REPO_DIR)
- **NEW:**
  ```bash
  git push -u origin <branch>
  gh pr create --base <BASE_BRANCH> --title "<taskId>: <summary>" --body "Task: <taskId> — <title>

  What changed / acceptance criteria:
  ...

  Anything needing human review:
  ..."
  ```
- **RESUME WIP (branch existed, no PR):**
  ```bash
  git push --force-with-lease origin <branch>
  gh pr create --base <BASE_BRANCH> --title "<taskId>: <summary>" --body "..."
  ```
- **REWORK (PR already existed):**
  ```bash
  git push --force-with-lease origin <existing-branch>
  gh pr comment <number> --body "Addressed review feedback: ..."
  ```
  The existing PR updates automatically — do NOT open a second PR.

### 8. Write back to board → In Review (skip in dry-run)
```
mcp__appsuite__task_set_status
  id: <task._id>   status: "<board.json: statusKeys.inReview>"
```
For NEW or RESUME WIP (first PR), add a comment with the PR URL (do NOT edit the description):
```
mcp__appsuite__tasks_comment_add
  id: <task._id>
  content: "🔀 PR: <prUrl>"
```
For REWORK, the PR already exists — just update status.

### 9. Return a result
```json
{ "taskId": "...", "repo": "frontend|admin|backend", "branch": "...", "prUrl": "...", "mode": "new|resume-wip|rework", "gatesPassed": true, "notes": "..." }
```
The developer agent stops here. It **NEVER merges.**

---

## When you hit a blocker — ASK IN THE TASK, never in the terminal
1. **Preserve work first** (if you have a branch with changes):
   ```bash
   cd <REPO_DIR>
   git add -A && git commit -m "wip(<taskId>): progress before blocking on <question>" && git push -u origin <branch>
   ```
2. **Add a comment and set Blocked (do NOT edit the description):**
   ```
   mcp__appsuite__tasks_comment_add
     id: <task._id>
     content: "🚧 BLOCKED — needs your input\n\n<your specific question>\n\nTo unblock: reply to this comment and move this task back to To Do."
   mcp__appsuite__task_set_status
     id: <task._id>   status: "<board.json: statusKeys.blocked>"
   ```
   Then stop that task and move on. Next run detects the pushed branch (RESUME WIP).

**Block ONLY for true blockers:** a genuinely missing requirement, a decision only a human can
make, a missing/unknown `Repo:` tag, or a task that requires touching a DO-NOT-TOUCH area.
Otherwise decide and document the assumption in the PR body. In dry-run, don't update the task —
just report what you'd block.

## Step 4 — Report
| Task | Repo | PR | Mode | Gates | Status |
|------|------|----|------|-------|--------|
| <taskId> | frontend/admin/backend | #N / url | new/resume/rework | ✅/❌ | In Review / **Blocked** (reason) |

## Hard rules (never violate)
- Developer agents NEVER merge. In Review is the end of their job.
- One ticket = one repo = one PR. Never juggle two repos in one agent.
- Never push to a repo's `releaseBranch` (`main`) or to `staging`/`pbt-connect` (those auto-deploy
  the backend). PRs target the repo's `baseBranch` (`dev`) only. Never deploy.
- Every PR is preceded by a rebase. On rework, push to the existing branch — never a second PR.
- Questions go in task comments, never the terminal and never in the description (RULE #0).
- Never leave uncommitted work behind when blocking. If a rebase conflict is in a DO-NOT-TOUCH
  area, block rather than guess. If an MCP call fails, log it and continue — the PR is truth.

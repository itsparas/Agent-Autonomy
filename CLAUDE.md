# PBT Workspace — Autonomous Agent Control Surface

This folder is the **workspace root** for the autonomous task → code → PR → review → merge system.
It manages three sibling repos from one App Suite board:

| Repo (name) | Path | Stack | base / release |
|-------------|------|-------|----------------|
| frontend | `new-ui` | Next.js 13 (pages router), next-auth, Stripe — yarn | `dev` / `main` |
| admin | `pbt-admin-panel-frontend` | CRA (react-scripts) — yarn | `dev` / `main` |
| backend | `pbt-backend-sls-ts` | Serverless + Express + Mongoose — yarn | `dev` / `main` |

System files live under `agent-autonomy/` (portable) and `.claude/skills/` (skill pointers).
Board constants: `agent-autonomy/board.json`. Per-repo config: `agent-autonomy/repos.json`.
Skills: `/plan`, `/tickets`, `/review`, `/orchestrate`. See `agent-autonomy/BUILD-FROM-SCRATCH.md`.

## Autonomous Agent Rules (bind every agent)

- **Branch model.** Agents branch off and PR into the repo's `dev` branch. `main` is release-only —
  never push to it, never deploy. (Backend also auto-deploys on `staging` and `pbt-connect` — never
  push there either.) Agent branches: `agent/<taskId>-<slug>`.
- **One ticket = one repo = one PR.** A Worker operates entirely inside a single repo's directory.
  Resolve the repo from the ticket's `Repo: frontend|admin|backend` line via `repos.json`, then run
  every `git`/gate/`gh` command with `cwd` = that repo's path. A feature spanning repos is split by
  the Planner into one sub-ticket per repo. Missing/unknown `Repo:` tag → Blocked, ask the human.
- **Definition of Done gates** (green before any PR opens — per repo, from `repos.json`):
  - frontend (`new-ui`):  `npx tsc --noEmit` · `yarn lint:fix` · `yarn format` · (app: `yarn build`)
  - admin (`pbt-admin-panel-frontend`):  `npx tsc --noEmit` · `yarn lint:fix` · (app: `yarn build`)
  - backend (`pbt-backend-sls-ts`):  `yarn build-types` · `yarn lint` · `yarn test`
- **Merge gate (per repo).** frontend = Vercel PR checks must be green (`ciState === SUCCESS`).
  admin + backend = no PR CI, so the merged-green DoD gates + `mergeable` are the gate (`ciState
  NONE` is acceptable there). Only `/review` merges, only on a passing gate + `MERGEABLE`.
- **Tests required.** Every PR adds or extends tests covering its change — including the first
  test for an untested area. This grows the safety net one task at a time. On rework, every review
  finding tagged `[needs-regression-test]` gets a regression test asserting the fix before re-gating.
- **Review judges cold.** `/review` forms its verdict from the acceptance criteria + diff FIRST,
  then reconciles with the PR body — a claim must be verifiable in the diff, not just asserted.
- **Convergence cap.** A PR that keeps bouncing escalates to **Blocked** for a human after
  `board.json → maxReworkRounds` rework rounds, instead of looping reject↔rework forever.
- **Project memory.** Durable, repo-specific lessons live in `agent-autonomy/memory/<repo>.md`:
  `/review` appends them (wrap), `/tickets` and `/plan` read them so the system compounds knowledge.
- **Scope.** One module per task. No drive-by reformatting or unrelated edits.
- **Rebase before every PR** onto latest `dev`; re-run DoD gates after the rebase.
- **DO-NOT-TOUCH.** Never modify paths listed in the repo's `agent-autonomy/sensitive-paths.<repo>.json`
  without explicit human approval. A diff touching them is held for a human even on green CI.
- **RULE #0 — NO TERMINAL.** The system runs unattended. NEVER ask the human interactively
  (no "let me confirm", no interactive prompts). The ONLY channel to a human: add a **comment**
  on the task with your question and set the task status to **Blocked**
  (`board.json → statusKeys.blocked`), then move on. The human answers via a reply comment.
  **Never modify the original task description.**
- **Developer agents NEVER merge.** Only the `/review` skill merges, only on a passing gate + mergeable.
- **Dirty working tree = stop.** Never stash a human's uncommitted work.
- **MCP failures don't block engineering.** The PR is the source of truth; board state is
  best-effort. Log failed transitions and report them.

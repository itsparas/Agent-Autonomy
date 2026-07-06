# /review — PR review orchestration (full procedure, multi-repo)

> Source of truth for the `/review` skill. The SKILL.md is a thin pointer.
> Includes the optional **Layered QA** second-reviewer pass (component #7).
> Config: board constants in `agent-autonomy/board.json`; per-repo config in `agent-autonomy/repos.json`.

You are the **review orchestrator**. Pull every open PR into each repo's base branch and drive one
**review agent per PR, sequentially**. Each decides **merge** (good) or **reject** (send back).
Review agents are the **only** mergers. Read the workspace `CLAUDE.md` first.

## Mode: dry-run vs live
- `/review dry-run` → review and comment, but do NOT merge and do NOT update the board.
- `/review` (live) → merge approved PRs, update board, send rejected ones back to To Do.

## Config you load first
- `agent-autonomy/board.json` → `boardId`, `statusKeys.*`, `mcp.tools.*` (and confirm tool names).
  If `statusKeys.*`/`boardId` are still `FILL_ME__…`, run dry-run only; do not merge/update live.
- `agent-autonomy/repos.json` → loop over `repos[]`.

## Preconditions (fail fast)
1. `gh` authenticated (`gh auth status`). 2. Working tree of each repo clean.

## Step 1 — List open PRs across ALL repos
For **each** repo in `repos.json`, run pr-list with `cwd = repo.path` so `gh` uses that repo's remote:
```bash
cd <repo.path>
node ../agent-autonomy/scripts/pr-list.mjs --base <repo.baseBranch> --repo <repo.name>
```
Tag each PR entry with its `repo.name`. Combine into one list:
`{ repo, number, title, url, branch, ticket, ciState, mergeable }`. If 0 total, report and stop.

**Resolve ticket → task `_id`:**
```
mcp__appsuite__tasks_list
  board: "<board.json: boardId>"   search: "<ticket>"   limit: 1
```
Use the first result's `_id`.

## Step 2 — Process one review agent per PR (sequential)
Process PRs ONE AT A TIME, in order. Do NOT spawn multiple agents in parallel. For each PR,
give the agent the `repo`, PR `number`, `url`, `branch`, `ticket`, `ciState`, the task `_id`, and
the repo's `mergeGate` + `sensitivePaths` (from `repos.json`). Wait for the review to fully
complete (merged or rejected) before moving to the next PR. Each agent runs its `gh`/git/guard
commands with `cwd = repo.path`. Each MUST:

### 1. Gather context — TWO PHASES (Skeptic discipline: judge cold, then reconcile)
The PR body argues for its own correctness; reading it first anchors the reviewer to that framing.
So judge against the criteria FIRST, with the diff alone, then read the PR's claims.

**Phase A — cold read (form your verdict here):**
- The task description (acceptance criteria) via the resolved `_id`.
- `gh pr diff <number>` — the raw diff only.
- Also load the repo's project memory for context on known gotchas:
  `agent-autonomy/memory/<repo.name>.md` (skip if the file does not exist).
- Write your provisional verdict + reasons against the acceptance criteria NOW, before reading the
  PR's own justification.

**Phase B — reconcile:**
- `gh pr view <number> --json title,body,comments,reviews`.
- If the PR body / prior review comments change your verdict, that flip is a signal worth recording —
  note it in your reasons (e.g. "diff looked incomplete until PR body clarified X"). Do not let the
  PR's self-justification silently overwrite a cold-read concern; a claim must be verifiable in the
  diff, not just asserted.

### 2. Judge — ALL applicable bars must pass to approve
- **Acceptance criteria:** the diff implements what the task asked for.
- **Diff quality:** correctness (no bugs), scope (one module, one repo, no churn), tests covering the change.
- **CI / merge gate (per-repo, read `repo.mergeGate`):**
  - `mergeGate === "ci"` (frontend `new-ui` — Vercel posts PR checks): require `ciState === SUCCESS`.
    `PENDING` → wait (`gh pr checks <number> --watch`). `FAILURE` → auto-reject.
  - `mergeGate === "dod"` (admin, backend — no PR CI): there is no CI signal, so `ciState` will be
    `NONE`. Treat the DoD gates (already run green by the Worker before the PR) + `mergeable` as the
    gate. Re-verify by checking the PR body states gates passed; if in doubt, you MAY re-run the
    repo's `dod` locally on the branch. Never block solely because `ciState === NONE` on a dod repo.

### 2b. Layered QA (for HIGH-RISK PRs only)
Decide risk by running the guard against this PR's diff with the repo's config:
```bash
cd <repo.path>
git diff --name-only origin/<repo.baseBranch>...<branch> \
  | node ../agent-autonomy/scripts/check-sensitive-paths.mjs --config <repo.sensitivePaths>
```
If the guard exits non-zero (sensitive paths touched), OR the diff is large, OR the first reviewer
flags it borderline: spawn a **second reviewer on a DIFFERENT model** (`model-strategy.md` → QA2 =
Sonnet, distinct from the Opus first reviewer) with the same context. Approve **only if both
agree**. On disagreement: reject with both sets of feedback, or escalate to a human by setting the
task Blocked. Don't double-review trivial diffs (cost discipline).

Note: a non-zero guard exit means a DO-NOT-TOUCH path was touched — even on a "dod"/green PR, hold
it for a human (do not auto-merge); escalate via Blocked or a clear PR comment.

### 3. Verdict → act (skip the act in dry-run)
Classify each finding by severity (DinoStack Skeptic tiers):
- **Critical** — blocks merge (correctness bug, security, breaks acceptance criteria).
- **Major** — blocks merge unless explicitly deferred with a reason.
- **Minor** — non-blocking (style, naming); note but do not reject on these alone.

Every **Critical/Major** finding MUST be phrased as a *testable assertion* (a regression test could
prove it fixed — e.g. "submitting an empty cart should return 400, currently 500"), so the developer
agent can write a test that locks the fix in. Tag each such finding `[needs-regression-test]`.

Return `{ repo, ticket, number, verdict: "approve"|"reject", reasons: [...], findings: [{severity, assertion, needsRegressionTest}] }`.

## Step 3 — Approve → merge (inside repo.path)
1. Confirm `mergeable === MERGEABLE` and the per-repo gate passed (ci: SUCCESS; dod: clean DoD).
   If `CONFLICTING`: do NOT merge — reject with "needs rebase onto <baseBranch>" (Step 4).
   If the guard flagged DO-NOT-TOUCH paths: do NOT auto-merge — hold for a human.
2. Merge: `gh pr merge <number> --squash --delete-branch`
3. Mark Done:
   ```
   mcp__appsuite__task_set_status
     id: <task._id>   status: "<board.json: statusKeys.done>"
   ```
4. `gh pr comment <number> --body "✅ Approved and merged."`

## Step 4 — Reject → send back for rework (inside repo.path)

**4.0 Convergence cap (check FIRST).** Count the existing `🔁 Review requested changes:` comments on
the task (you already fetched the thread). If sending this rejection back would make the count reach
`board.json → maxReworkRounds`, the task is not converging — do NOT bounce it to To Do again.
Instead **escalate to a human** (this is DinoStack's convergence-failure detection in your idiom):
```
mcp__appsuite__tasks_comment_add
  id: <task._id>
  content: "🚧 BLOCKED — review not converging after <N> rework rounds.\n\nUnresolved findings:\n<the still-failing Critical/Major findings>\n\nLast diff: <prUrl>\nA human needs to decide: re-scope the ticket, accept a deferral, or take it over.\n\nTo unblock: reply and move back to To Do."
mcp__appsuite__task_set_status
  id: <task._id>   status: "<board.json: statusKeys.blocked>"
```
Leave the PR open, then stop this PR and move to the next. Do NOT proceed to 4.1.

**4.1 Normal reject (under the cap):**
1. `gh pr comment <number> --body "<actionable, dev-agent-readable feedback>"` — list each
   Critical/Major finding as its testable assertion, carrying the `[needs-regression-test]` tag.
2. Add a comment on the task and move to To Do (do NOT edit the description):
   ```
   mcp__appsuite__tasks_comment_add
     id: <task._id>
     content: "🔁 Review requested changes:\n<feedback summary, one line per finding>\n[needs-regression-test] <each Critical/Major assertion>\nSee: <prUrl>"
   mcp__appsuite__task_set_status
     id: <task._id>   status: "<board.json: statusKeys.todo>"
   ```
3. **Leave the PR open** — the developer agent pushes fixes to the same branch next `/tickets` run.

## Step 5 — Report
| Repo | PR | Task | Gate | Verdict | Outcome |
|------|----|------|------|---------|---------|
| frontend/admin/backend | #N | <ticket> | ci ✅ / dod ✅ | approve/reject | merged / sent back (reason) |

## Step 6 — Wrap → compound project memory (one append per repo touched this run)
Compounding knowledge is what makes the *system* (not just the human) get smarter per ticket. After
the run, for each repo you touched, append any **new, reusable** lesson to
`agent-autonomy/memory/<repo.name>.md` (create the file from the header in `memory/README.md` if
absent). Capture ONLY durable, project-specific facts — never per-ticket trivia:
- A finding you saw **repeat** across PRs (systemic codebase issue worth a heads-up to future Workers).
- A gate/tooling gotcha discovered this run (e.g. "admin `lint:fix` rewrites import order — commit
  after running it", "backend `yarn test` needs the mongo memory-server, ~90s cold").
- A convention or trap that a fresh developer agent would otherwise re-learn the hard way.

Append as a dated bullet: `- (YYYY-MM-DD, <taskId>) <lesson>`. Keep each file short and high-signal
— prune duplicates rather than letting it grow unbounded. If nothing reusable surfaced, write nothing.
This is best-effort (RULE #0 / MCP-failures-don't-block applies): a failed memory write never blocks a merge.

## Hard rules
- Review agents are the only mergers. Never merge `CONFLICTING`, never merge a frontend PR on
  red/pending Vercel CI, never auto-merge a PR that touched DO-NOT-TOUCH paths.
- Never push to any repo's `main`/`staging`/`pbt-connect`. Never deploy.
- A rejection must leave all three: a PR comment, a task comment (`🔁 Review requested changes:`), and status → To Do. Never modify the original task description.

# Autonomous Agent System — Single-File Build Kit

> **What this file is.** A complete, self-contained blueprint for an autonomous
> **task → code → PR → review → merge** system driven by AI coding agents. Drop this one file
> into any repository and an AI can build the entire system from it — every other file's full
> contents is inlined below. There are **no external references**; nothing else needs to exist.
>
> **You (the AI) reading this: your job.**
> 1. Read §0–§4 to understand the architecture and fill in the **CONFIG** table (§1) by
>    inspecting the repo and asking the human *once* for anything you can't infer.
> 2. Create every file in the **File Manifest** (§3) using the verbatim templates in §6,
>    replacing every `{{TOKEN}}` with the CONFIG value.
> 3. Run the **dry-run verification** (§7) before going live.
> Do not invent structure — the templates are battle-tested. Generalize only via the tokens.

---

## ⚡ Operator Quick-Start (the human reads this; the model obeys it)

**Human:** place this file anywhere in the repo (root is fine — this file's own location does not
matter; the system it builds always goes under `agent-autonomy/` + `{{SKILLS_DIR}}`). Make sure
your task board's MCP is connected in the harness. Then paste this kickoff prompt:

> Read `BUILD-FROM-SCRATCH.md` and build the entire system it describes.
> 1. Infer every CONFIG token (§1) you can from this repo (package.json scripts, CI files, git
>    remotes, available MCP tools).
> 2. For anything you cannot infer with confidence — board/project IDs, status keys, the board's
>    real MCP tool names, and the per-stage model choices — **STOP and ask me in one consolidated
>    list before writing any files.**
> 3. **Never leave a `{{TOKEN}}` unreplaced** in a generated file. If a token is still unknown
>    after asking, do not write that file.
> 4. Then create every file in the manifest (§3) from the verbatim templates (§6), append the
>    rules block (§5) to the agent-instructions file, and run the §7 dry-run on one seed task.
> 5. Report what you created, what you asked about, and the dry-run result.

**Model:** follow that prompt exactly. The single most important rule: **ask once, up front, for
the values you can't infer — then proceed end-to-end without leaving placeholders.** A half-built
setup with `{{TOKEN}}`s left in is worse than stopping to ask.

### Things you (the model) will almost certainly need to ask the human
- `{{PROJECT_ID}}`, `{{BOARD_ID}}`, and the five status keys (`{{S_TODO}}` … `{{S_DONE}}`) — these
  live in the board, not the repo.
- Whether the board MCP is connected and its actual tool names (the `{{BOARD_MCP}}_*` shape is an
  assumption — verify against the tools you can see).
- The per-stage model assignments (`{{WORKER_MODEL}}`, `{{REVIEWER_MODEL}}`, `{{QA2_MODEL}}`,
  `{{PLANNER_MODEL}}`, `{{ORCHESTRATOR_MODEL}}`, `{{CHEAP_MODEL}}`, `{{PREMIUM_MODEL}}`).

Everything else (DoD gate commands, base/release branch, host CLI, skills dir, ticket prefix) you
should infer from the repo and state your inference for confirmation rather than asking.

---

## 0. The core idea (read first)

**The IP is not the code — it's the agent definitions.** The whole system is a handful of
markdown files (skills + orchestration procedures) plus two tiny `.mjs` helpers and one JSON
guard. There is **no bespoke runtime, no server, no framework**. The AI coding harness is the
execution engine; the **task board is the control surface**; the code-host CLI (`gh`, `glab`,
etc.) is the bridge to PRs.

Get the markdown right — roles, rules, boundaries, knowledge, assigned model — and the underlying
models become interchangeable parts. That portability is the asset: a new repo is "copy one
folder, change three things."

```
+---------------------+        +------------------+        +----------------+
|  Task Board         |  MCP   |   AI Harness     |  CLI   |   Code Host     |
|  (any board w/ MCP) |<------>|  (orchestrator)  |<------>|  (PRs/Branches) |
+---------------------+        +------------------+        +----------------+
        |                              |
   Human watches board          Spawns parallel agents:
   answers blockers             Planner / Worker / Reviewer
```

**Two roles, strict separation:**

| Role | Skill | Can write code? | Can merge? |
|------|-------|-----------------|-----------|
| Developer / Worker | `/tickets` | Yes | **Never** |
| Reviewer | `/review` | No | **Yes — the only merger** |
| Planner | `/plan` | No (creates tickets) | No |
| Boss / Orchestrator | `/orchestrate` | No (routes the others) | No |

---

## 1. CONFIG — fill these in first

Discover each value by inspecting the repo (package.json scripts, CI files, git remotes, the
board's MCP tools). Ask the human only for what you genuinely cannot infer (board IDs, status
keys). Worked example values are from the reference deployment — **replace them**.

| Token | Meaning | How to find it | Example |
|-------|---------|----------------|---------|
| `{{HARNESS}}` | AI coding harness in use | the tool you're running in | Claude Code |
| `{{SKILLS_DIR}}` | where the harness discovers skills | harness docs | `.claude/skills/` |
| `{{HOST_CLI}}` | code-host CLI for PRs | `git remote -v` → host | `gh` (GitHub) |
| `{{BASE_BRANCH}}` | integration branch PRs target | default non-release branch | `development` |
| `{{RELEASE_BRANCH}}` | release branch agents must NOT touch | — | `main` |
| `{{BRANCH_PREFIX}}` | agent branch namespace | convention | `agent/` |
| `{{TICKET_PREFIX}}` | ticket id prefix in branch names | the board | `TSK` (→ `TSK-0388`) |
| `{{DOD_TYPECHECK}}` | type-check command | package.json / build files | `pnpm typecheck` |
| `{{DOD_LINT}}` | lint auto-fix command | package.json | `pnpm lint:fix` |
| `{{DOD_FORMAT}}` | format command | package.json | `pnpm format:fix` |
| `{{DOD_BUILD}}` | build command (optional gate) | package.json | `pnpm --filter web build` |
| `{{BOARD_MCP}}` | MCP namespace for the task board | list available MCP tools | `mcp__appsuite__tasks` |
| `{{PROJECT_ID}}` | board project id (internal) | ask human / board MCP | `69bbaabfaf764a90a114e55c` |
| `{{BOARD_ID}}` | board id (internal) | ask human / board MCP | `6a32758e42a95aac8afac42a` |
| `{{S_TODO}}` | status key: ready for agent | board | `todo` |
| `{{S_INPROGRESS}}` | status key: picked up | board | `in-progress` |
| `{{S_INREVIEW}}` | status key: PR opened | board | `in-review` |
| `{{S_BLOCKED}}` | status key: needs human input | board | `custom-1781691806042` |
| `{{S_DONE}}` | status key: merged | board | `done` |

> **Board MCP tool names** referenced below assume these exist (adjust suffixes to your server):
> `{{BOARD_MCP}}_tasks_list`, `{{BOARD_MCP}}_task_get`, `{{BOARD_MCP}}_task_set_status`,
> `{{BOARD_MCP}}_task_update`, `{{BOARD_MCP}}_comment_add`, `{{BOARD_MCP}}_task_comments`,
> and (for the Planner) `{{BOARD_MCP}}_task_create`.
> All agent communication (PR links, blocked questions, review feedback) goes via comments —
> never by editing the task description. If `task_create` does not exist, the Planner falls back
> to writing a proposal and asking the human to create tickets (documented in its template).

> **Multi-repo workspace?** If this system manages several repos (e.g. separate backend + frontend
> + admin repos under one parent folder), the single-value tokens above (`{{BASE_BRANCH}}`,
> `{{DOD_*}}`, `{{RELEASE_BRANCH}}`, sensitive paths) become **per-repo** and live in a
> `repos.json` registry instead. Read **§11 Multi-Repo Workspace Mode** before filling in CONFIG.

---

## 2. What's "core" vs. "enhancement"

Build the core first; it's a working autonomous loop on its own. Then layer the enhancements.

| # | Component | Skill | Tier | Closes |
|---|-----------|-------|------|--------|
| 1 | Foundations (rules, gates, guard) | — | **Core** | the invariants every agent inherits |
| 2 | Worker | `/tickets` | **Core** | turns tickets into PRs |
| 3 | Reviewer | `/review` | **Core** | merges good PRs, bounces bad ones |
| 4 | Planner | `/plan` | Enhancement | idea → board tickets (fully autonomous) |
| 5 | Orchestrator | `/orchestrate` | Enhancement | one boss entry, routes the rest |
| 6 | Multi-model strategy | `model-strategy.md` | Enhancement | cost/quality per stage |
| 7 | Layered QA | (in `/review`) | Enhancement | second reviewer, different model |

---

## 3. File Manifest (what to create)

```
agent-autonomy/                       # portable folder — copy to any repo
  BUILD-FROM-SCRATCH.md               # THIS FILE
  sensitive-paths.json                # DO-NOT-TOUCH patterns           (§6.1)
  scripts/pr-list.mjs                 # list open PRs + ticket + CI     (§6.2)
  scripts/check-sensitive-paths.mjs   # auto-merge guard                (§6.3)
  tickets-orchestration.md            # /tickets procedure (Worker)     (§6.5)
  review-orchestration.md             # /review procedure (Reviewer)    (§6.7)
  plan-orchestration.md               # /plan procedure (Planner)       (§6.9)
  orchestrate.md                      # /orchestrate procedure (Boss)   (§6.11)
  model-strategy.md                   # multi-model briefs              (§6.12)

{{SKILLS_DIR}}                        # thin pointers (harness discovers skills here)
  tickets/SKILL.md                    # → tickets-orchestration.md      (§6.4)
  review/SKILL.md                     # → review-orchestration.md       (§6.6)
  plan/SKILL.md                       # → plan-orchestration.md         (§6.8)
  orchestrate/SKILL.md                # → orchestrate.md                (§6.10)

<project agent-instructions file>     # e.g. CLAUDE.md / AGENTS.md — append the rules block (§5)
<CI config>                           # ensure CI gates PRs into {{BASE_BRANCH}}
```

**Why the split:** the harness discovers skills only under `{{SKILLS_DIR}}`, but the whole system
(docs + scripts) lives under `agent-autonomy/` so it copies as one folder. Each `SKILL.md` is a
thin pointer to its `*-orchestration.md` source of truth.

---

## 4. Build order

1. **Foundations** — append the rules block (§5) to the project's agent-instructions file; create
   `sensitive-paths.json` (§6.1) tuned to this repo; create both scripts (§6.2, §6.3); confirm CI
   gates PRs into `{{BASE_BRANCH}}`.
2. **Worker** — create `tickets/SKILL.md` (§6.4) + `tickets-orchestration.md` (§6.5).
3. **Reviewer** — create `review/SKILL.md` (§6.6) + `review-orchestration.md` (§6.7).
4. **Dry-run** the core (§7). Only proceed once it's clean.
5. **Planner** — `plan/SKILL.md` (§6.8) + `plan-orchestration.md` (§6.9).
6. **Orchestrator** — `orchestrate/SKILL.md` (§6.10) + `orchestrate.md` (§6.11).
7. **Multi-model** — `model-strategy.md` (§6.12); set `model:` deliberately on every agent/skill.
8. **Layered QA** — add the second-reviewer pass already templated inside §6.7.

---

## 5. Foundations — rules block (append to the project's agent-instructions file)

Add this verbatim (tokens replaced) to `CLAUDE.md` / `AGENTS.md` / equivalent. These bind **every**
spawned agent.

````markdown
## Autonomous Agent Rules (bind every agent)

- **Branch model.** Agents branch off and PR into `{{BASE_BRANCH}}`. `{{RELEASE_BRANCH}}` is
  release-only — never push to it, never deploy. Agent branches: `{{BRANCH_PREFIX}}<taskId>-<slug>`.
- **Definition of Done gates** (green before any PR opens):
  ```bash
  {{DOD_TYPECHECK}}
  {{DOD_LINT}}
  {{DOD_FORMAT}}
  # when feasible for app changes:
  {{DOD_BUILD}}
  ```
- **Tests required.** Every PR adds or extends tests covering its change — including the first
  test for an untested area. This grows the safety net one task at a time.
- **Scope.** One module per task. No drive-by reformatting or unrelated edits.
- **Rebase before every PR** onto latest `{{BASE_BRANCH}}`; re-run DoD gates after the rebase.
- **DO-NOT-TOUCH.** Never modify paths listed in `agent-autonomy/sensitive-paths.json` without
  explicit human approval. A diff touching them is held for a human even on green CI.
- **RULE #0 — NO TERMINAL.** The system runs unattended. NEVER ask the human interactively
  (no "let me confirm", no interactive prompts). The ONLY channel to a human: append your
  question to the task description and set the task status to **Blocked** (`{{S_BLOCKED}}`),
  then move on. The human answers on the board.
- **Developer agents NEVER merge.** Only the `/review` skill merges, only on green CI + mergeable.
- **Dirty working tree = stop.** Never stash a human's uncommitted work.
- **MCP failures don't block engineering.** The PR is the source of truth; board state is
  best-effort. Log failed transitions and report them.
````

---

## 6. FILE CONTENTS (copy each verbatim, replacing tokens)

### 6.1 `agent-autonomy/sensitive-paths.json`

Tune `patterns` to this repo's danger zones (anything that can silently corrupt data or ship
code: DB migrations/schema, auth, secrets, CI config, shared UI, infra config). `re` is a JS
regex matched against repo-relative paths (forward slashes). Example shown for a Next.js +
Supabase monorepo — **replace with this project's real danger zones**.

```json
{
  "_comment": "DO-NOT-TOUCH paths for the auto-merge guard (scripts/check-sensitive-paths.mjs). A PR whose diff matches any pattern is held for a human even on green CI. Keep in sync with the DO NOT TOUCH list in the agent-instructions file. 're' is a JS regex matched against repo-relative paths (forward slashes).",
  "patterns": [
    { "label": "DB migrations",      "re": "^apps/web/supabase/migrations/" },
    { "label": "DB schema snapshot", "re": "^apps/web/supabase/schema\\.sql$" },
    { "label": "DB seed",            "re": "^apps/web/supabase/seed\\.sql$" },
    { "label": "Auth feature pkg",   "re": "^packages/features/auth/" },
    { "label": "Auth routes",        "re": "^apps/web/app/\\(auth\\)/" },
    { "label": "Shared UI package",  "re": "^packages/ui/" },
    { "label": "Secrets / env",      "re": "(^|/)\\.env(\\..*)?$" },
    { "label": "CI/CD workflows",    "re": "^\\.github/workflows/" },
    { "label": "Monorepo config",    "re": "^(turbo\\.json|pnpm-workspace\\.yaml)$" }
  ]
}
```

### 6.2 `agent-autonomy/scripts/pr-list.mjs`

Generic (`{{HOST_CLI}}` = `gh`). Lists open PRs into the base branch with the ticket id parsed
from each branch name. If your host CLI isn't `gh`, adapt the `exec` call but keep the JSON shape.

```javascript
#!/usr/bin/env node
/**
 * pr-list.mjs — list open PRs into the base branch, with the ticket id parsed from
 * each branch name (agent/<TICKET-ID>-<slug>). Used by /review to assign one agent per PR.
 *
 * Shells out to `gh` (must be authenticated). Emits JSON to stdout.
 * Usage: node agent-autonomy/scripts/pr-list.mjs [--base <branch>]
 * Output: { base, count, prs: [{ number, title, url, branch, ticket, ciState, mergeable }] }
 *   ciState — SUCCESS | FAILURE | PENDING | NONE (rolled up from status checks)
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const exec = promisify(execFile);
function arg(flag, fallback) {
  const i = process.argv.indexOf(flag);
  return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}
const BASE = arg('--base', 'development'); // replace default with {{BASE_BRANCH}}

function ticketFromBranch(branch) {
  const m = /^agent\/([A-Z0-9]+-\d+)-/i.exec(branch || '');
  return m ? m[1].toUpperCase() : null;
}
function rollupCi(rollup) {
  if (!Array.isArray(rollup) || rollup.length === 0) return 'NONE';
  let pending = false;
  for (const c of rollup) {
    const status = c.status || c.state;
    const conclusion = c.conclusion || c.state;
    if (status && status !== 'COMPLETED') pending = true;
    if (conclusion === 'FAILURE' || conclusion === 'ERROR' || conclusion === 'CANCELLED') return 'FAILURE';
  }
  return pending ? 'PENDING' : 'SUCCESS';
}
try {
  const { stdout } = await exec('gh', [
    'pr', 'list', '--base', BASE, '--state', 'open',
    '--json', 'number,title,url,headRefName,mergeable,statusCheckRollup', '--limit', '50',
  ]);
  const raw = JSON.parse(stdout || '[]');
  const prs = raw.map((p) => ({
    number: p.number, title: p.title, url: p.url, branch: p.headRefName,
    ticket: ticketFromBranch(p.headRefName), ciState: rollupCi(p.statusCheckRollup),
    mergeable: p.mergeable, // MERGEABLE | CONFLICTING | UNKNOWN
  }));
  process.stdout.write(JSON.stringify({ base: BASE, count: prs.length, prs }, null, 2) + '\n');
} catch (err) {
  console.error(`pr-list failed (is gh authenticated?): ${String(err.message || err)}`);
  process.exit(1);
}
```

### 6.3 `agent-autonomy/scripts/check-sensitive-paths.mjs`

Fully generic — reads patterns from `sensitive-paths.json`. **Fails closed** (exit 2 = could not
run = treat as "do not auto-merge").

```javascript
#!/usr/bin/env node
/**
 * check-sensitive-paths.mjs — the auto-merge guard.
 * Reads newline-separated changed paths on stdin (e.g. `git diff --name-only <base>...HEAD`):
 *   0 → no DO-NOT-TOUCH paths touched → safe to auto-merge on green CI
 *   1 → at least one sensitive path touched → wait for a human (prints which)
 *   2 → guard could not run (missing/bad config) → callers MUST treat like exit 1
 * Patterns come from agent-autonomy/sensitive-paths.json (so this script is portable).
 * Usage: git diff --name-only <base>...HEAD | node agent-autonomy/scripts/check-sensitive-paths.mjs
 */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const configPath = path.resolve(here, '..', 'sensitive-paths.json');

let SENSITIVE;
try {
  const raw = JSON.parse(await readFile(configPath, 'utf8'));
  if (!raw || !Array.isArray(raw.patterns) || raw.patterns.length === 0) {
    throw new Error('"patterns" must be a non-empty array');
  }
  SENSITIVE = raw.patterns.map((p, i) => {
    if (!p || typeof p.re !== 'string' || typeof p.label !== 'string') {
      throw new Error(`patterns[${i}] must have string "label" and "re"`);
    }
    try { return { label: p.label, re: new RegExp(p.re) }; }
    catch (e) { throw new Error(`patterns[${i}] ("${p.label}") invalid regex: ${e.message}`); }
  });
} catch (err) {
  console.error(`GUARD FAILED — could not load ${configPath}: ${err.message}`);
  console.error('Exit 2: do NOT auto-merge. Fix sensitive-paths.json (non-empty "patterns" of {label, re}).');
  process.exit(2);
}
const input = await new Promise((resolve) => {
  let buf = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (d) => (buf += d));
  process.stdin.on('end', () => resolve(buf));
});
function normalizePath(p) {
  let s = p.trim();
  if (s.startsWith('"') && s.endsWith('"')) s = s.slice(1, -1);
  s = s.replace(/^\.\//, '');
  return s;
}
const files = input.split('\n').map((s) => s.trim()).filter(Boolean).map(normalizePath);
const hits = [];
for (const f of files) for (const rule of SENSITIVE) if (rule.re.test(f)) hits.push({ file: f, label: rule.label });
if (hits.length > 0) {
  console.error('BLOCKED: PR touches DO-NOT-TOUCH paths — must be merged by a human:');
  for (const h of hits) console.error(`  - ${h.file}  (${h.label})`);
  process.exit(1);
}
console.log(`OK: ${files.length} changed file(s), none sensitive — eligible for auto-merge on green CI.`);
process.exit(0);
```

### 6.4 `{{SKILLS_DIR}}tickets/SKILL.md`

````markdown
---
name: tickets
description: Pull all "To Do" tasks from the task board and run a developer agent per task in parallel — each marks the task In Progress, branches off latest {{BASE_BRANCH}}, codes, tests, rebases, and opens a PR (moving the task to In Review). Developer agents NEVER merge (the /review skill does) and NEVER ask in the terminal — questions go on the task via the Blocked state.
model: {{WORKER_MODEL}}
---

# /tickets — ticket orchestration

## ⛔ RULE #0 — YOU HAVE NO TERMINAL. NEVER ASK THE HUMAN INTERACTIVELY.
This runs unattended. The human watches the **board**, not the terminal. The ONLY way to reach a
human is to add a **comment** on the task with your question and set status to Blocked
(`{{S_BLOCKED}}`), then move on. **Never modify the original task description.** Applies to
unclear scope, ambiguous requirements, and DO-NOT-TOUCH cascades. (Commit+push WIP first if
you have edits.)

**The full procedure lives in `agent-autonomy/tickets-orchestration.md`.** Read that file now and
follow it exactly — it is the source of truth. If it's missing, the autonomy folder wasn't copied
into this repo — stop and tell the user.
````

### 6.5 `agent-autonomy/tickets-orchestration.md`

````markdown
# /tickets — ticket orchestration (full procedure)

> Source of truth for the `/tickets` skill. The SKILL.md is a thin pointer.

> ## ⛔ RULE #0 — YOU HAVE NO TERMINAL. NEVER ASK THE HUMAN INTERACTIVELY.
> Runs unattended (often inside a loop). The human watches the **board**. NEVER pause for a reply.
> The ONE way to reach a human: add a **comment** on the task with your question and set status to
> Blocked (`{{S_BLOCKED}}`), then move on. The human answers by replying in the comments and moving
> the task back to To Do. **Never modify the original task description.**
> **If you catch yourself about to ask in the terminal, use Blocked.**

You are the **orchestrator**. Pull every "To Do" task and drive one **developer agent per task,
in parallel**, all the way to a PR. You do not write feature code yourself — you delegate.
Read the project agent-instructions file first; those rules bind every agent you spawn.

**Developer agents NEVER merge.** They produce a PR and set the task to In Review; `/review` is
the only thing that merges. After a `/tickets` run, run `/review`.

## Board constants
```
Project _id : {{PROJECT_ID}}
Board   _id : {{BOARD_ID}}
Status keys : {{S_TODO}} | {{S_INPROGRESS}} | {{S_INREVIEW}} | {{S_BLOCKED}} (Blocked) | {{S_DONE}}
```

## Mode: dry-run vs live
- `/tickets dry-run` — do everything through opening the PR, but do NOT write status back. Use first.
- `/tickets` (live) — status write-backs happen.

## Preconditions (fail fast)
1. `{{HOST_CLI}}` is authenticated (PRs go through it).
2. Working tree is clean. If not, stop — do not stash the user's work.

## Step 1 — Pull ready tasks
```
{{BOARD_MCP}}_tasks_list
  board:  "{{BOARD_ID}}"
  status: "{{S_TODO}}"
  limit:  25
```
Each result: `{ _id, taskId, title, description, status, ... }`. `_id` is used in all later MCP
calls; `taskId` (e.g. `{{TICKET_PREFIX}}-0388`) is the display id used in branch names.
If empty, report "No ready tasks" and stop. Otherwise list `taskId + title` before fanning out.

## Step 2 — Fan out one developer agent per task (parallel)
Spawn agents concurrently (multiple agent calls in one message), one per task. Give each its
`_id`, `taskId`, `title`, `description`. Each MUST follow this exact sequence:

### 0. Read the task first
Read the current description before anything. A To Do task can be:
- (a) Brand-new — no branch, no PR, clean description.
- (b) Bounced from review — description contains `🔁 Review requested changes:`. An open PR exists; REWORK it.
- (c) Previously Blocked, now answered — description contains `🚧 BLOCKED` + a human answer. A WIP branch exists; RESUME.

### 1. Mark In Progress (skip in dry-run)
```
{{BOARD_MCP}}_task_set_status
  id: <task._id>   status: "{{S_INPROGRESS}}"
```

### 2. Detect which of THREE shapes this is
Run `git fetch origin`, then check for an existing branch/PR:
```bash
{{HOST_CLI}} pr list --state open --search "head:{{BRANCH_PREFIX}}<taskId>-"
git ls-remote --heads origin "{{BRANCH_PREFIX}}<taskId>-*"
```
- **No branch, no PR → NEW:**
  ```bash
  git checkout {{BASE_BRANCH}} && git pull --ff-only origin {{BASE_BRANCH}}
  git checkout -b {{BRANCH_PREFIX}}<taskId>-<slug>   # slug = kebab-case title, ≤48 chars
  ```
- **Remote branch exists, no PR → RESUME WIP:** branch holds a `wip:` commit; do NOT start fresh.
  ```bash
  git checkout <existing-branch> && git pull origin <existing-branch>
  ```
  Read the description for the human's answer, then continue from the WIP commit.
- **Open PR exists → REWORK:** do NOT open a new branch.
  ```bash
  git checkout <existing-branch> && git pull origin <existing-branch>
  ```
  Read feedback from BOTH: the task description (`🔁 Review requested changes:`) and
  `{{HOST_CLI}} pr view <number> --json comments,reviews` (line comments are authoritative; PR wins on conflict).

### 3. Implement the change
Scoped to one module. No drive-by reformatting or unrelated changes.

### 4. Add tests and run DoD gates
```bash
{{DOD_TYPECHECK}}
{{DOD_LINT}}
{{DOD_FORMAT}}
```
For app changes, also `{{DOD_BUILD}}` if feasible. All gates green before pushing.

### 5. Rebase onto latest base (non-negotiable)
```bash
git fetch origin && git rebase origin/{{BASE_BRANCH}}
```
Resolve conflicts. If a conflict is in a DO-NOT-TOUCH area or non-trivial, **block the task**.

### 6. Re-run DoD gates after the rebase
A rebase can break a green tree. Re-run typecheck + lint.

### 7. Push and open / update PR
- **NEW:**
  ```bash
  git push -u origin <branch>
  {{HOST_CLI}} pr create --base {{BASE_BRANCH}} --title "<taskId>: <summary>" --body "Task: <taskId> — <title>\n\nWhat changed / acceptance criteria:\n...\n\nAnything needing human review:\n..."
  ```
- **RESUME WIP (branch existed, no PR):**
  ```bash
  git push --force-with-lease origin <branch>
  {{HOST_CLI}} pr create --base {{BASE_BRANCH}} --title "<taskId>: <summary>" --body "..."
  ```
- **REWORK (PR already existed):**
  ```bash
  git push --force-with-lease origin <existing-branch>
  {{HOST_CLI}} pr comment <number> --body "Addressed review feedback: ..."
  ```
  The existing PR updates automatically — do NOT open a second PR.

### 8. Write back to board → In Review (skip in dry-run)
```
{{BOARD_MCP}}_task_set_status
  id: <task._id>   status: "{{S_INREVIEW}}"
```
For NEW or RESUME WIP (first PR), add a comment with the PR URL (do NOT edit the description):
```
{{BOARD_MCP}}_comment_add
  id: <task._id>
  content: "🔀 PR: <prUrl>"
```
For REWORK, the PR already exists — just update status.

### 9. Return a result
```json
{ "taskId": "...", "branch": "...", "prUrl": "...", "mode": "new|resume-wip|rework", "gatesPassed": true, "notes": "..." }
```
The developer agent stops here. It **NEVER merges.**

---

## When you hit a blocker — COMMENT ON THE TASK, never in the terminal
1. **Preserve work first** (if you have a branch with changes):
   ```bash
   git add -A && git commit -m "wip(<taskId>): progress before blocking on <question>" && git push -u origin <branch>
   ```
2. **Add a comment and set Blocked (do NOT edit the description):**
   ```
   {{BOARD_MCP}}_comment_add
     id: <task._id>
     content: "🚧 BLOCKED — needs your input\n\n<your specific question>\n\nTo unblock: reply to this comment and move this task back to To Do."
   {{BOARD_MCP}}_task_set_status
     id: <task._id>   status: "{{S_BLOCKED}}"
   ```
   Then stop that task and move on. Next run detects the pushed branch (RESUME WIP).

**Block ONLY for true blockers:** a genuinely missing requirement, a decision only a human can
make, or a task that requires touching a DO-NOT-TOUCH area. Otherwise decide and document the
assumption in the PR body. In dry-run, don't update the task — just report what you'd block.

## Step 4 — Report
| Task | PR | Mode | Gates | Status |
|------|----|------|-------|--------|
| <taskId> | #N / url | new/resume/rework | ✅/❌ | In Review / **Blocked** (reason) |

## Hard rules (never violate)
- Developer agents NEVER merge. In Review is the end of their job.
- Never push to `{{RELEASE_BRANCH}}`. Never deploy. PRs target `{{BASE_BRANCH}}` only.
- Every PR is preceded by a rebase. On rework, push to the existing branch — never a second PR.
- Questions go in the task description, never the terminal (RULE #0).
- Never leave uncommitted work behind when blocking. If a rebase conflict is in a DO-NOT-TOUCH
  area, block rather than guess. If an MCP call fails, log it and continue — the PR is truth.
````

### 6.6 `{{SKILLS_DIR}}review/SKILL.md`

````markdown
---
name: review
description: Pull all open PRs into {{BASE_BRANCH}} and run a review agent per PR in parallel — each judges the work against the ticket's acceptance criteria, diff quality, and green CI, then either merges the PR + marks the ticket Done, or comments and moves the ticket back to To Do for rework. Review agents are the only mergers. Use after a /tickets run.
model: {{REVIEWER_MODEL}}
---

# /review — PR review orchestration

**The full procedure lives in `agent-autonomy/review-orchestration.md`.** Read that file now and
follow it exactly — it is the source of truth. If it's missing, the autonomy folder wasn't copied
into this repo — stop and tell the user.
````

### 6.7 `agent-autonomy/review-orchestration.md`

(Includes the optional **Layered QA** second-reviewer pass — component #7.)

````markdown
# /review — PR review orchestration (full procedure)

> Source of truth for the `/review` skill. The SKILL.md is a thin pointer.

You are the **review orchestrator**. Pull every open PR into `{{BASE_BRANCH}}` and drive one
**review agent per PR, in parallel**. Each decides **merge** (good) or **reject** (send back).
Review agents are the **only** mergers. Read the project agent-instructions file first.

## Mode: dry-run vs live
- `/review dry-run` → review and comment, but do NOT merge and do NOT update the board.
- `/review` (live) → merge approved PRs, update board, send rejected ones back to To Do.

## Board constants
```
Board _id   : {{BOARD_ID}}
Status keys : {{S_INREVIEW}} | {{S_TODO}} | {{S_DONE}} | {{S_BLOCKED}} (Blocked)
```

## Preconditions (fail fast)
1. `{{HOST_CLI}}` authenticated. 2. Working tree clean.

## Step 1 — List open PRs
```bash
node agent-autonomy/scripts/pr-list.mjs --base {{BASE_BRANCH}}
```
Each entry: `{ number, title, url, branch, ticket, ciState, mergeable }`. If 0, report and stop.

**Resolve ticket → task `_id`:**
```
{{BOARD_MCP}}_tasks_list
  board: "{{BOARD_ID}}"   search: "<ticket>"   limit: 1
```
Use the first result's `_id`.

## Step 2 — Fan out one review agent per PR (parallel)
Give each agent the PR `number`, `url`, `branch`, `ticket`, `ciState`, and the task `_id`. Each MUST:

### 1. Gather context
- `{{HOST_CLI}} pr diff <number>`
- `{{HOST_CLI}} pr view <number> --json title,body,comments,reviews`
- The task description (acceptance criteria) via the resolved `_id`.

### 2. Judge — ALL three bars must pass to approve
- **Acceptance criteria:** the diff implements what the task asked for.
- **Diff quality:** correctness (no bugs), scope (one module, no churn), tests covering the change.
- **CI:** `ciState === SUCCESS`. PENDING → wait (`{{HOST_CLI}} pr checks <number> --watch`). FAILURE → auto-reject.

### 2b. Layered QA (optional, for HIGH-RISK PRs only)
Decide risk:
```bash
git diff --name-only origin/{{BASE_BRANCH}}...<branch> | node agent-autonomy/scripts/check-sensitive-paths.mjs
```
If the guard exits non-zero, OR the diff is large, OR the first reviewer flags it borderline:
spawn a **second reviewer on a DIFFERENT model** ({{QA2_MODEL}}) with the same context. Approve
**only if both agree**. On disagreement: reject with both sets of feedback, or escalate to a human
by setting the task Blocked. Don't double-review trivial diffs (cost discipline).

### 3. Verdict → act (skip the act in dry-run)
Return `{ ticket, number, verdict: "approve"|"reject", reasons: [...] }`.

## Step 3 — Approve → merge
1. Confirm `mergeable === MERGEABLE` and `ciState === SUCCESS`. If `CONFLICTING`: do NOT merge —
   reject with "needs rebase onto {{BASE_BRANCH}}" (Step 4).
2. Merge: `{{HOST_CLI}} pr merge <number> --squash --delete-branch`
3. Mark Done:
   ```
   {{BOARD_MCP}}_task_set_status
     id: <task._id>   status: "{{S_DONE}}"
   ```
4. `{{HOST_CLI}} pr comment <number> --body "✅ Approved and merged."`

## Step 4 — Reject → send back for rework
1. `{{HOST_CLI}} pr comment <number> --body "<actionable, dev-agent-readable feedback>"`
2. Add a comment on the task and move to To Do (do NOT edit the description):
   ```
   {{BOARD_MCP}}_comment_add
     id: <task._id>
     content: "🔁 Review requested changes:\n<feedback summary>\nSee: <prUrl>"
   {{BOARD_MCP}}_task_set_status
     id: <task._id>   status: "{{S_TODO}}"
   ```
3. **Leave the PR open** — the developer agent pushes fixes to the same branch next `/tickets` run.

## Step 5 — Report
| PR | Task | CI | Verdict | Outcome |
|----|------|----|---------|---------|
| #N | <ticket> | ✅/❌ | approve/reject | merged / sent back (reason) |

## Hard rules
- Review agents are the only mergers. Never merge on red/pending CI, never merge `CONFLICTING`.
- Never push to `{{RELEASE_BRANCH}}`. Never deploy.
- A rejection must leave all three: a PR comment, a task comment (`🔁 Review requested changes:`), and status → To Do. Never modify the original task description.
````

### 6.8 `{{SKILLS_DIR}}plan/SKILL.md`

````markdown
---
name: plan
description: Take a raw idea, research the codebase (and web if needed), surface findings, confirm with the human, then create board-ready tickets in the To Do column that /tickets will pick up. This is the ONE skill allowed to ask the human interactively — it runs attended, not in a loop.
model: {{PLANNER_MODEL}}
---

# /plan — idea → board tickets

**The full procedure lives in `agent-autonomy/plan-orchestration.md`.** Read it now and follow it
exactly. If it's missing, stop and tell the user.
````

### 6.9 `agent-autonomy/plan-orchestration.md`

````markdown
# /plan — idea → board tickets (full procedure)

> Source of truth for the `/plan` skill. Unlike /tickets and /review, this skill runs **attended**
> and IS allowed one interactive confirmation gate. Do not run it inside a polling loop.

You turn a raw idea into board-ready tickets that `/tickets` picks up — closing the loop to
fully autonomous (idea → code → review → merge). Read the project agent-instructions file first.

## Board constants
```
Project _id : {{PROJECT_ID}}
Board   _id : {{BOARD_ID}}
Status keys : {{S_TODO}} (where new tickets land)
```

## Procedure

### 1. RESEARCH (read-only — write nothing, create nothing)
- **Codebase:** grep/glob the relevant modules; read existing patterns; find reuse opportunities.
- **Web/docs (optional):** confirm library/API behavior before proposing new code.
- **Surface:** affected areas, risks, DO-NOT-TOUCH overlaps (`agent-autonomy/sensitive-paths.json`),
  and open questions.

### 2. PROPOSE
Draft a ticket breakdown. Each ticket:
- scoped to ONE module (small enough for a single Worker pass),
- has a clear title and explicit **acceptance criteria**,
- notes risk / sensitive-path overlap.

### 3. CONFIRM (the one human gate)
Present the proposed tickets. Ask: create them, refine, or discuss further? **Do NOT create
tickets without explicit approval.**

### 4. CREATE (on approval)
For each approved ticket:
```
{{BOARD_MCP}}_task_create
  board:  "{{BOARD_ID}}"
  title:  "<concise title>"
  description: "<context>\n\nAcceptance criteria:\n- ...\n\nRisk / sensitive: ..."
  status: "{{S_TODO}}"
```
**Fallback if `{{BOARD_MCP}}_task_create` does not exist:** write the proposal to a markdown file,
present it, and ask the human to create the tickets manually. Log this limitation in the report.

### 5. REPORT
| Proposed ticket | Scope | Risk | Created? (taskId) |
|-----------------|-------|------|-------------------|

## Hard rules
- Research is read-only. Never write code or open branches in /plan.
- Never create tickets without explicit human approval.
- Every created ticket must be Worker-shaped: single module, explicit acceptance criteria,
  sensitive-path flag. Garbage-in here multiplies downstream.
````

### 6.10 `{{SKILLS_DIR}}orchestrate/SKILL.md`

````markdown
---
name: orchestrate
description: The single boss entry point. Routes a raw idea or instruction to the right pipeline — /plan → /tickets → /review — and reports at each gate. Thin: it invokes the other skills in order and aggregates their reports; it does not reimplement them.
model: {{ORCHESTRATOR_MODEL}}
---

# /orchestrate — boss / router

**The full procedure lives in `agent-autonomy/orchestrate.md`.** Read it now and follow it exactly.
If it's missing, stop and tell the user.
````

### 6.11 `agent-autonomy/orchestrate.md`

````markdown
# /orchestrate — boss / router (full procedure)

> Source of truth for the `/orchestrate` skill. Keep it THIN — it routes and aggregates; it does
> NOT reimplement Worker/Reviewer/Planner logic. Its value is one conversational surface.

You are the boss the human talks to. Read the project agent-instructions file first.

## Routing
```
INPUT                          → PIPELINE
raw idea / feature request      → /plan (confirm tickets) → /tickets → /review
"process the board" / "run it"  → /tickets → /review
"review only"                   → /review
a specific stage by name        → just that stage
```

## Between stages
- After each stage, print a summary table (what moved, what blocked).
- **Stop at the Planner's confirm gate** — the human approves tickets before /tickets runs.
- Surface **Blocked** tasks prominently so the human can answer them on the board.
- If a stage reports failures, report them and ask the human whether to continue — but only at
  these designed gates, never mid-stage (the sub-skills are non-interactive by RULE #0).

## Loop mode
Unattended polling stays with the loop primitives (the Orchestrator is for attended, idea-to-merge
runs):
```
loop 20m /tickets     # re-pull To Do every 20 min
loop 10m /review      # review open PRs every 10 min
```

## Report
A single roll-up across stages: ideas planned → tickets created → PRs opened → PRs merged →
tasks blocked.
````

### 6.12 `agent-autonomy/model-strategy.md`

Set `model:` deliberately on every skill/agent frontmatter (the `{{*_MODEL}}` tokens above), then
document why here. This turns "multi-model" from a claim into evidence.

````markdown
# Multi-Model Strategy

Model choice lives in each agent's `model:` frontmatter — never baked into pipeline logic. Swapping
a backend is a one-line edit. Assign by **stakes**: cheap models for low-stakes mechanical work,
premium for hard reasoning.

| Stage / agent | What it must do | Stakes | Chosen model | Why |
|---------------|-----------------|--------|--------------|-----|
| Branch/slug naming, status writes, PR-list parsing | mechanical string + API work | low | {{CHEAP_MODEL}} | no reasoning; cost-sensitive, runs often |
| Worker — typical ticket | implement one scoped module + tests | medium | {{WORKER_MODEL}} | balance of cost and capability |
| Worker — complex/architectural | multi-file or design-sensitive change | high | {{PREMIUM_MODEL}} | needs deep reasoning |
| Reviewer — merge gate | judge correctness, scope, tests, CI | high | {{REVIEWER_MODEL}} | the final quality gate |
| Layered QA — second pass | catch what the first reviewer missed | high, diverse | {{QA2_MODEL}} | MUST differ from reviewer to avoid shared blind spots |
| Planner — research + breakdown | research, scope, write acceptance criteria | medium-high | {{PLANNER_MODEL}} | upstream quality multiplies downstream |

## Method (evidence, not vibes)
1. Write a one-paragraph brief of what each stage must accomplish.
2. Run candidate models against the brief on real tasks.
3. Record the winner + rationale in the table above. Re-test when the model landscape shifts.

## Cost discipline
- Cheap models for routine automation; premium reserved for hard reasoning.
- Layered QA fires only on high-risk PRs, never trivial diffs.
- Because model choice is per-agent config, dial cost up/down per stage without re-architecting.
````

---

## 7. Verification — dry-run before going live

1. Create one tiny, real, low-risk task (a pure helper or validation tweak — nothing in
   DO-NOT-TOUCH). Set it to **To Do** on the board.
2. Run `/tickets dry-run`. Confirm it: branches off `{{BASE_BRANCH}}` as
   `{{BRANCH_PREFIX}}<taskId>-slug`, changes only that module, adds/extends a test, runs the DoD
   gates green.
3. Review the diff for scope creep; confirm it touched **no** DO-NOT-TOUCH area.
4. Confirm it opened a PR into `{{BASE_BRANCH}}` and did **not** merge or deploy.
5. Run `/review dry-run`. Confirm the review agent reads the diff + acceptance criteria correctly
   and reaches a sensible verdict.
6. Test the guard directly:
   ```bash
   git diff --name-only origin/{{BASE_BRANCH}}...HEAD | node agent-autonomy/scripts/check-sensitive-paths.mjs
   echo "exit: $?"   # 0 = clean, 1 = sensitive, 2 = guard misconfigured
   ```
7. Only after a few clean runs, relax supervision and enable live mode + polling.

---

## 8. Safety guardrails (never relax without thought)

1. Agents **never merge** — only `/review`, only on green CI + `MERGEABLE`.
2. Agents **never push to `{{RELEASE_BRANCH}}`**, **never deploy**.
3. **DO-NOT-TOUCH** paths hold a PR for a human even on green CI (the guard fails closed).
4. **Dirty working tree = stop** — never stash a human's uncommitted work.
5. **Rebase before every PR**; re-run gates after.
6. **Questions go on the board, never the terminal** (RULE #0). `/plan` is the only attended skill.
7. **MCP failures don't block engineering** — the PR is the source of truth; board is best-effort.

---

## 9. Honest limitations + roadmap

- **No visual observability.** If the board MCP has no comment API, all agent→human comms ride on
  task-description updates. You trust outcomes + QA gates, not a live view. *Roadmap: visual
  human-in-the-loop board.*
- **Pipeline setup is slow.** Defining + dry-run-testing agents before "concreting" a pipeline is
  real work. *Roadmap: friendly UI for non-technical staff.*
- **No formal loop/error/cost controls.** Polling exists but lacks retry caps and loop detection.
  *Roadmap: formalize these; the swappable-model design already enables cost tiering.*

---

## 10. Porting to the next repo (20 minutes)

1. Copy the `agent-autonomy/` folder (with this file) into the new repo.
2. Add the four thin `{{SKILLS_DIR}}*/SKILL.md` pointers.
3. Edit **three things**: `sensitive-paths.json` (this repo's danger zones), the rules block in the
   agent-instructions file (repo facts + gate commands), and the board constants/tokens.
4. Point the DoD gates at the new repo's commands; ensure CI gates PRs into the integration branch.
5. Run the §7 dry-run on one seed task. Then relax supervision.

Everything else — roles, rules, boundaries, model assignments — travels in the markdown. **The
agent definitions are the asset.**

---

## 11. Multi-Repo Workspace Mode (optional)

Use this when one task board drives **several separate git repos** (e.g. backend + frontend +
admin), each with its own remote, branches, CI, and gate commands. Instead of installing the
system inside one repo, install it **once at the workspace root** (the parent folder that contains
all the repos) and give it a registry of the repos it manages.

### 11.1 The golden rule

> **One ticket = one repo = one PR.** A Worker operates entirely inside a single repo's working
> directory. A feature that spans repos (e.g. a backend endpoint + the frontend that calls it) is
> **split by the Planner into one sub-ticket per repo**, each producing its own PR. Never let a
> single agent juggle two repos, two rebases, and two PRs — that is where the system breaks.

Cross-repo **ordering** (merge the backend before the frontend that depends on it) is modeled as a
ticket dependency and sequenced by the Planner/human. Atomic cross-repo merges are **not** solved
here — see §11.7.

### 11.2 Install layout (workspace root)

```
<workspace-root>/                 # harness runs from here; contains all repos as siblings
  {{SKILLS_DIR}}                  # skills discovered at workspace root
    tickets/  review/  plan/  orchestrate/   (SKILL.md each — unchanged)
  agent-autonomy/
    BUILD-FROM-SCRATCH.md
    repos.json                    # THE REGISTRY (§11.3) — replaces single-value tokens
    sensitive-paths.<repo>.json   # one per repo (§11.5)
    scripts/pr-list.mjs           # called per repo with cwd = repo path
    scripts/check-sensitive-paths.mjs   # takes --config <file> (§11.5)
    *-orchestration.md            # same procedures, now repo-parametrized (§11.6)
  backend-repo/   frontend-repo/   admin-repo/      # the managed repos
```

### 11.3 `agent-autonomy/repos.json` (the registry)

Per-repo config replaces the flat CONFIG tokens. Worked example with the reference workspace's
three repos — **confirm every value, especially the backend's** (its base branch and gates differ):

```json
{
  "repos": [
    {
      "name": "frontend",
      "path": "ResaPermis-Front-V1",
      "baseBranch": "development",
      "releaseBranch": "main",
      "hostCli": "gh",
      "dod": ["pnpm typecheck", "pnpm lint:fix", "pnpm format:fix"],
      "buildGate": "pnpm --filter web build",
      "sensitivePaths": "agent-autonomy/sensitive-paths.frontend.json"
    },
    {
      "name": "admin",
      "path": "Resapermis-V1-Admin",
      "baseBranch": "development",
      "releaseBranch": "main",
      "hostCli": "gh",
      "dod": ["pnpm typecheck", "pnpm lint:fix", "pnpm format:fix"],
      "buildGate": "pnpm build",
      "sensitivePaths": "agent-autonomy/sensitive-paths.admin.json"
    },
    {
      "name": "backend",
      "path": "resapermis-api",
      "baseBranch": "feature/development",
      "releaseBranch": "main",
      "hostCli": "gh",
      "dod": ["npm test"],
      "buildGate": null,
      "sensitivePaths": "agent-autonomy/sensitive-paths.backend.json",
      "_note": "CONFIRM: backend gate commands + base branch differ from the pnpm apps. Fill in real typecheck/lint/build once known."
    }
  ]
}
```

### 11.4 Ticket → repo routing

Every ticket must declare its target repo. Pick the mechanism your board supports, in this order:
1. **A board label/tag per repo** (best — structured, filterable).
2. **A `Repo: <name>` line in the description** (default; works on any board, no custom-field API).
3. **One board per repo** (only if repos are fully independent — loses the single control surface).

Convention for option 2 (what the agents parse):
```
Repo: backend
```
If a ticket has **no repo tag or an unknown one**, the Worker does NOT guess — it sets the task
**Blocked** and asks the human which repo (RULE #0). The Planner always writes the `Repo:` tag on
every ticket it creates.

### 11.5 Per-repo sensitive paths + guard change

- One `sensitive-paths.<repo>.json` per repo (each repo has different danger zones — the backend's
  migrations/auth are not the frontend's). Same schema as §6.1.
- `check-sensitive-paths.mjs` takes a `--config` flag so callers select the right file. Replace the
  fixed `configPath` line in §6.3 with:
  ```javascript
  function arg(flag, fallback) {
    const i = process.argv.indexOf(flag);
    return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
  }
  const configArg = arg('--config', null);
  const configPath = configArg
    ? path.resolve(process.cwd(), configArg)
    : path.resolve(here, '..', 'sensitive-paths.json'); // single-repo fallback
  ```
  Reviewer calls it as: `... | node agent-autonomy/scripts/check-sensitive-paths.mjs --config <repo.sensitivePaths>`.

### 11.6 What changes in the orchestration procedures

The Worker (§6.5) and Reviewer (§6.7) procedures are unchanged in logic — they just **resolve the
repo first** and run every git/gate/PR command inside that repo's directory:

**Worker (`/tickets`), insert before "Step 2 / step 0 Read the task":**
> **Resolve the repo.** Read the `Repo:` tag from the description and look it up in
> `agent-autonomy/repos.json`. From here, `REPO_DIR = <repo.path>`, `{{BASE_BRANCH}}` =
> `repo.baseBranch`, `{{RELEASE_BRANCH}}` = `repo.releaseBranch`, the DoD gates = `repo.dod`
> (+ `repo.buildGate`), `{{HOST_CLI}}` = `repo.hostCli`, and the sensitive-paths config =
> `repo.sensitivePaths`. **Run every `git` / gate / `gh` command with `cwd = REPO_DIR`** (e.g.
> `git -C <REPO_DIR> ...`, or `cd <REPO_DIR> && ...`). No repo tag / unknown repo → Blocked, ask.

**Reviewer (`/review`), change Step 1 to loop over repos:**
> For each repo in `repos.json`, run `node agent-autonomy/scripts/pr-list.mjs --base
> <repo.baseBranch>` **with `cwd = repo.path`** (so `gh` uses that repo's remote). Tag each PR with
> its repo name, then fan out review agents across the combined list. Each review agent runs its
> `gh` / guard commands in its PR's repo dir and uses that repo's `sensitivePaths` for the §2b guard.

Branch naming (`{{BRANCH_PREFIX}}<taskId>-<slug>`) stays the same — it's local to each repo's remote,
so there's no collision risk across repos.

**Planner (`/plan`):** when an idea spans repos, produce **one ticket per repo**, each tagged
`Repo: <name>`, with cross-repo dependencies noted in the description ("depends on TSK-XXXX in
backend; merge that first").

### 11.7 Honest limitation: cross-repo atomicity

There is no two-phase commit across repos. A backend+frontend feature lands as two independent PRs
that merge at different times; between the two merges the system can be in an inconsistent state.
Mitigations: keep changes backward-compatible (additive backend first, frontend second), sequence
via ticket dependencies, and gate the dependent ticket behind the prerequisite's merge. For
anything that must ship atomically, flag it for a coordinated human merge.

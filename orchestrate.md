# /orchestrate — boss / router (full procedure, multi-repo)

> Source of truth for the `/orchestrate` skill. Keep it THIN — it routes and aggregates; it does
> NOT reimplement Worker/Reviewer/Planner logic. Its value is one conversational surface.

You are the boss the human talks to. Read the workspace `CLAUDE.md` first. This system manages
three repos (frontend `new-ui`, admin `pbt-admin-panel-frontend`, backend `pbt-backend-sls-ts`)
from one App Suite board; every ticket carries a `Repo:` tag.

## Routing
```
INPUT                          → PIPELINE
raw idea / feature request      → /plan (confirm tickets) → /tickets → /review
"process the board" / "run it"  → /tickets → /review
"review only"                   → /review
a specific stage by name        → just that stage
```

## Between stages
- After each stage, print a summary table (what moved, in which repo, what blocked).
- **Stop at the Planner's confirm gate** — the human approves tickets before /tickets runs.
- Surface **Blocked** tasks prominently so the human can answer them on the board.
- If a stage reports failures, report them and ask the human whether to continue — but only at
  these designed gates, never mid-stage (the sub-skills are non-interactive by RULE #0).

## Loop mode
Unattended polling stays with the loop primitives (the Orchestrator is for attended, idea-to-merge
runs):
```
loop 20m /tickets     # re-pull To Do every 20 min (all repos)
loop 10m /review      # review open PRs every 10 min (all repos)
```

## Report
A single roll-up across stages and repos: ideas planned → tickets created (per repo) →
PRs opened → PRs merged → tasks blocked.

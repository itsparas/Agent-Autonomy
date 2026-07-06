# Project memory — compounding cross-session knowledge

Per-repo, append-only lessons that make the **system** (not just the human) smarter per ticket.
This is DinoStack's compounding-memory idea grafted onto the PBT pipeline.

## Who reads / writes

| Skill | Action | When |
|-------|--------|------|
| `/review` | **writes** (Step 6 — Wrap) | after a run, appends new reusable lessons per repo touched |
| `/tickets` | **reads** (Step 0b) | a developer agent loads its repo's file before coding |
| `/plan` | **reads** (Step 1 — Research) | the planner folds known traps into acceptance criteria |

One file per repo, named by `repos.json → repos[].name`: `frontend.md`, `admin.md`, `backend.md`.

## What belongs here (high-signal only)

- A review finding that **repeated** across PRs → a systemic codebase trap future Workers should know.
- A gate / tooling gotcha (e.g. "admin `lint:fix` rewrites import order — commit after running it").
- A convention or pitfall a fresh agent would otherwise re-learn the hard way.

## What does NOT belong here

- Per-ticket trivia, one-off decisions, anything already in `CLAUDE.md` / code / git history.
- Secrets, credentials, or anything sensitive.

## Format

One dated bullet per lesson; keep each file short and pruned (dedupe rather than grow unbounded):

```
- (YYYY-MM-DD, HPLA-0388) <durable, project-specific lesson>
```

Writes are **best-effort** — per RULE #0 and "MCP failures don't block engineering", a failed
memory write never blocks a merge or a PR.

# Install / Port this kit

`agent-autonomy/` is self-contained. To activate it in a workspace (or port it to a new one),
the harness requires two things to live at the **workspace root** (not inside this folder),
because Claude Code only discovers skills at `<root>/.claude/skills/` and only reads `CLAUDE.md`
by walking up from the working directory:

```
<workspace-root>/
├── .claude/skills/{tickets,review,plan,orchestrate}/SKILL.md   ← must be here (discovery)
├── CLAUDE.md                                                   ← must be here (binds agents)
└── agent-autonomy/                                             ← the portable kit (this folder)
```

## Activate (same or new workspace)

From the workspace root:

```bash
# 1. place the skills where the harness discovers them
mkdir -p .claude/skills
cp -r agent-autonomy/.claude/skills/. .claude/skills/

# 2. put the rules where they bind every agent (append, or use as the root CLAUDE.md)
cp agent-autonomy/CLAUDE.md CLAUDE.md      # new workspace
# (existing workspace: append the "Autonomous Agent Rules" block to your root CLAUDE.md instead)
```

## What is "live" vs "mirror"

- **Live (harness reads these):** `<root>/.claude/skills/**` and `<root>/CLAUDE.md`.
- **Mirror (portable master, this folder):** `agent-autonomy/.claude/skills/**` and
  `agent-autonomy/CLAUDE.md`.

If you edit a SKILL.md or the rules, update **both** the live copy and the mirror so they don't
drift — or treat the mirror as the master and re-run the copy commands above.

## Per-workspace config to review before live mode

- `agent-autonomy/repos.json` — repo paths, base/release branches, DoD gates, merge gate.
- `agent-autonomy/board.json` — board ids, status keys, MCP tool names.
- `agent-autonomy/sensitive-paths.<repo>.json` — DO-NOT-TOUCH patterns per repo.

See `BUILD-FROM-SCRATCH.md` §10 (porting) and §11 (multi-repo) for the full procedure.

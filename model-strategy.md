# Multi-Model Strategy

Model choice lives in each agent's `model:` frontmatter — never baked into pipeline logic. Swapping
a backend is a one-line edit. Assign by **stakes**: cheap models for low-stakes mechanical work,
premium for hard reasoning. Frontmatter uses Claude Code's short aliases (`opus`, `sonnet`, `haiku`).

| Stage / agent | What it must do | Stakes | Chosen model | Why |
|---------------|-----------------|--------|--------------|-----|
| Branch/slug naming, status writes, PR-list parsing | mechanical string + API work | low | `haiku` | no reasoning; cost-sensitive, runs often |
| Worker — typical ticket (`/tickets`) | implement one scoped module + tests | medium | `sonnet` | balance of cost and capability |
| Worker — complex/architectural | multi-file or design-sensitive change | high | `opus` | needs deep reasoning |
| Reviewer — merge gate (`/review`) | judge correctness, scope, tests, CI | high | `opus` | the final quality gate |
| Layered QA — second pass | catch what the first reviewer missed | high, diverse | `sonnet` | MUST differ from reviewer (Opus) to avoid shared blind spots |
| Planner — research + breakdown (`/plan`) | research, scope, write acceptance criteria | medium-high | `opus` | upstream quality multiplies downstream |
| Orchestrator (`/orchestrate`) | route stages, aggregate reports | medium | `sonnet` | conversational routing, no deep code reasoning |

## Token map (for reference)
- `opus`   → claude-opus-4-8 (deepest reasoning; reviewer, planner, premium/complex worker)
- `sonnet` → claude-sonnet-4-6 (balanced; worker, QA2, orchestrator)
- `haiku`  → claude-haiku-4-5 (cheap mechanical work)

## Method (evidence, not vibes)
1. Write a one-paragraph brief of what each stage must accomplish.
2. Run candidate models against the brief on real tasks.
3. Record the winner + rationale in the table above. Re-test when the model landscape shifts.

## Cost discipline
- Cheap models for routine automation; premium reserved for hard reasoning.
- Layered QA fires only on high-risk PRs (sensitive-path hits, large diffs, borderline calls), never trivial diffs.
- Because model choice is per-agent config, dial cost up/down per stage without re-architecting.

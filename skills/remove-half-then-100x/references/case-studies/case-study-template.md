# Case Study: `<repo-slug>` (`YYYY-MM-DD`)

- **Stack:** `<languages, frameworks, test runner, DB, AI/external services>`
- **Scope:** `<baseline → final milestone in isolated worktree>`
- **Primary Levers Chosen:** `<e.g., codebase cycles & dead code | test suite speed & unlocked seams | LLM pipeline | latency | UI/UX outcome steps>`

## 1. Context & Baseline Diagnosis

What the repo did, why bloat had accumulated (root causes of **sediment**), and the exact pinned **budget** written before touching code.

| Pillar | Metric | Baseline | Budget | Final | Delta | Basis |
|---|---|---:|---:|---:|---:|---|
| Codebase | Prod code lines / complexity (`scc`) | | | | | Measured |
| Codebase | Circular edges / unused exports / clones | | | | | Measured |
| Tests | Test files / declarations / runtime cases | | | | | Measured |
| Tests | Tracked test+support ratio (`git ls-files`) | | | | | Measured |
| Tests | Standalone test wall time | | | | | Measured |
| Tests | Line / branch coverage | | | | | Measured |
| 100x | `<primary multiplier 1>` | | | | | Measured |
| 100x | `<primary multiplier 2>` | | | | | Measured / Modeled |

**Separated `git diff --numstat --no-renames` (`<baseline>..HEAD`):**
- Production: `<files> | +<add> / -<del> (net <net>)`
- Tests & support: `<files> | +<add> / -<del> (net <net>)`
- Tooling/docs: `<files> | +<add> / -<del> (net <net>)`

## 2. Pillar 1 — Codebase Subtraction (What, Why, How)

- **What was deleted or collapsed:** dead modules, duplicate helpers, circular imports, N+1 roundtrips.
- **Why it existed & why removing it was safe:** root cause and surviving public seam.
- **How it was executed:** ordering of commits, tools used (`scc`, `knip`, `jscpd`, `depcruise`, domain glossary).

## 3. Pillar 2 — Test Subtraction & Unlocked Seams (What, Why, How)

- **Root causes of test sediment:** patterns that drove test volume or slowness.
- **Lane partition, retired layers, and keepers:** table of lanes → retired files → canonical keepers.
- **Unlocked seams deleted:** list of production exports, fake switches, shims, and fixtures removed once redundant tests disappeared.
- **Retained slow tests:** which slow tests stayed and the exact contract each guards.

## 4. Pillar 3 — 100x Multipliers (What, Why, How)

For each chosen multiplier (LLM pipeline, runtime latency, UI/UX outcome steps, etc.):
- **Diagnosis:** exact bottleneck measured at baseline.
- **Redesign:** what changed and why it produced a step-function gain without increasing net complexity.
- **Proof harness:** deterministic eval, live latency run, KLM-GOMS model, or browser check.

## 5. Failures, Surprises & False Greens Caught

*(The highest-value section for future agents: document every non-obvious bug, reviewer finding, false green, tool gotcha, or surviving red mutation encountered and how it was solved.)*

| # | Category | Where | What Happened | How It Was Caught | Fix & Transferable Lesson |
|---|---|---|---|---|---|
| 1 | | | | | |

## 6. Preservation Review, Red Mutations & Live Walk

- **Independent reviewers:** scope, regressions found, preservation gaps restored.
- **Red mutations:** table of `file:line → keeper test → CAUGHT`.
- **Live walk & demo:** environment, steps passed, console/page/HTTP error counts, artifact type (redact private hosts, users, and client names to neutral placeholders without inventing tiers or claiming real rows were synthetic).
- **Honest unverified limits:** everything not exercised live and why.

## 7. Anti-Regrowth Rules Proposed

Concrete rules proposed for the target repo's `AGENTS.md` / `CLAUDE.md` drawn directly from the sediment patterns found in this run.

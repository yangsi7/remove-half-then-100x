---
name: remove-half-then-100x
description: Subtract bloat from an existing codebase and its test suite while preserving every product contract, then 100x its highest-leverage outcomes with measured proof.
disable-model-invocation: true
---

# Remove Half, Then 100x

Transform an existing working codebase in one disciplined order: measure the baseline, subtract redundant production code, subtract test **sediment** and the **unlocked seams** it kept alive, then multiply the product's highest-leverage outcomes — proving every claim with before-vs-after measurements, independent review, **red mutations**, and a live walk.

Read [`GLOSSARY.md`](GLOSSARY.md) before starting so every plan, ledger, and review shares the same leading words. This is a living skill: each completed run appends a sanitized **case study** so future runs inherit its discovered traps and failure modes.

## Core Discipline

- **Subtract before adding.** Deleting dead layers, duplicate helpers, and redundant tests reveals the real seams before any redesign begins.
- **Pin every budget before editing.** Re-measure on `HEAD` with the exact baseline commands.
- **Count production lines separately from test lines.** Always report `git diff --numstat --no-renames` split across production, test/support, and tooling so test deletions stay distinct from production changes.
- **Coverage is a floor, not proof.** Independent review and **red mutations** prove every contract survived **subtraction**.

## Phase 0 — Isolate, Consult & Baseline

1. Inspect the repo's default branch, gate command, and limits (`AGENTS.md` / `CLAUDE.md`). Create a dedicated git worktree branched from the default branch, leaving the main checkout untouched. Set `<proof-dir>` to `/tmp/remove-half-<repo>/`, an already-gitignored scratch directory defined by `AGENTS.md`, or `.remove-half/` added to `.git/info/exclude` so scratch proof never dirties `git status --short`.
2. Consult [`references/case-studies/index.md`](references/case-studies/index.md) and read only the case studies whose stack or failure modes match the target repo.
3. Run `node <skill-dir>/scripts/measure-codebase.mjs --repo <worktree> --out <proof-dir>/baseline.json` (add `--support-pattern <regex>` when the repo uses custom fixture names outside standard folders) to capture tracked implementation/test/support ratios, language mix, installed tools, and `scc` production complexity. Install missing read-only analysis CLI tools (`scc`, `knip`, `jscpd`, `dependency-cruiser`, coverage provider, or language equivalents) when they sharpen diagnosis.
4. Capture pillar baselines before editing:
   - **Codebase:** production lines, cyclomatic complexity, circular dependency edges, unused exports/files, duplicate clones, and hot-path timings.
   - **Tests:** test file count, declaration count, expanded runtime case count, tracked test+support line ratio, standalone test-suite wall time, and aggregate + per-file line and branch coverage.
   - **100x pillars:** select the 2–3 levers dominating product value in this repo (e.g., LLM turns/cost/grounding, hot-path latency/queries, UI/UX **outcome steps** and above-the-fold clarity) and record a repeatable benchmark (plus before-screenshots when UI is a chosen pillar).
5. Write explicit numerical **budgets** for all three pillars into `<proof-dir>/LEDGER.md`.

**Done when:** `<proof-dir>/baseline.json`, `<proof-dir>/LEDGER.md` with pinned budgets, a per-file coverage baseline, and (when UI is in scope) before-screenshots exist on disk at the baseline commit.

## Phase 1 — Subtract the Codebase First

1. Apply the deletion test and deep-module principles (`codebase-design`): delete dead files, dormant integrations, unused feature flags, pass-through wrappers, and copy-pasted helpers.
2. When two or more names describe one domain concept across modules, sharpen the model with `domain-modeling` (lazily creating or updating the repo's `GLOSSARY.md`) and collapse duplicate paths behind one canonical owner.
3. Break every circular dependency in core modules by extracting shared leaf types/helpers into a single canonical leaf module.
4. Collapse bloated orchestrators and duplicate DB/network roundtrips into deep modules with narrow public interfaces.
5. Commit coherent **subtraction** slices and run the repo's full gate after each slice.

**Done when:** circular edges, unused exports, clones, and net production lines meet the Phase 0 **budget** in `<proof-dir>/LEDGER.md` (or every remaining edge/export/clone is justified in writing), and the full gate passes.

## Phase 2 — Subtract Tests & Unlocked Seams

1. Run `test-audit` in **Campaign Mode** (`test-audit`'s `references/campaign.md` and `references/coverage.md` own the lane partition, `R/F/C/D` ledgering, and named **keepers**; default budget is `<= 2.0 pp` aggregate and `<= 5.0 pp` per-file coverage delta). Prioritize retiring test **sediment** and slow harness redundancy (repeated subprocess spawns, real sleeps, brute-force loops over identical branches, append-only per-PR/per-round snapshot suites), and run the pruned suite in shuffled order (e.g., `--sequence.shuffle`, `pytest-randomly`, or `go test -shuffle=on`) to expose order coupling. Also check non-code contracts that unit coverage cannot see (SQL/RLS policies, migrations, auth guards, IaC).
2. Immediately after test pruning, run unused-export analysis (`knip`, `vulture`, `golangci-lint`, or language equivalent) and delete every **unlocked seam** exposed by the retired tests, including test fixtures housed inside production directories.
3. Re-measure coverage (aggregate and per-file) and standalone test wall time using the exact Phase 0 commands.

**Done when:** declarations, runtime cases, test+support ratio, and wall time meet the written **budget** (or every retained test guards a named contract in the ledger), zero hand-written test-only production exports remain, aggregate and per-file coverage stay within budget (every per-file drop over tolerance restored or proven a denominator artifact), and the full gate passes.

## Phase 3 — 100x the Highest-Leverage Pillars

Implement the step-function upgrades chosen in Phase 0 while keeping net architecture simpler than baseline:

- **LLM/AI pipelines:** replace multi-turn text-parse loops with native structured outputs, merge redundant sequential calls into single-call schemas where privacy and accuracy hold, route effort/model tiers per stage, close grounding gaps, and lock regressions behind a fast deterministic eval suite.
- **Hot-path latency & data:** collapse N+1 DB/API roundtrips, cache read-heavy snapshots with explicit invalidation, and verify live latency before and after.
- **UI & UX:** load `impeccable` (or the project's own design-system skill if installed) to compress **outcome steps** (inline workflows, master-detail split panes, auto-save, keyboard shortcuts, bundle actions), lift primary content above the fold, unify shared UI primitives, and verify WCAG AA contrast and mobile bounds.

**Done when:** every chosen 100x pillar meets its Phase 0 **budget** in `<proof-dir>/LEDGER.md` on its repeatable benchmark/eval with net architecture simpler than baseline and a green repo gate.

## Phase 4 — Independent Preservation Review & Red Mutations

Verify across a fresh context boundary:

1. Dispatch fresh read-only reviewers briefed with the commit range, diff, and file paths alone (zero prior reasoning):
   - **Code & preservation review** across every lane to catch **preservation gaps**, **false greens**, and regressions from **unlocked-seam** deletions.
   - **Visual/UX review** (when UI is in scope) inspecting fresh desktop and mobile screenshots for layout, hierarchy, contrast, and overflow defects.
2. Restore every confirmed **preservation gap** and resolve every blocker and major finding.
3. Run **red mutations** covering at least one pruned production owner per lane plus every restored contract and fixed **false green**: apply a deliberate single-line production breakage, run its **keeper** to confirm non-zero exit, revert byte-for-byte, and verify `git diff` is empty.

**Done when:** zero blockers or majors remain open from independent review, every sampled **red mutation** turns its **keeper** red, and `git status --short` is clean.

## Phase 5 — Live Walk, Recorded Demo & Final Scorecard

1. Run the target repo's complete gate suite on final `HEAD` (typecheck, lint, format, tests, production build).
2. Re-measure standalone test wall time, per-file coverage vs baseline, and run:
   - `node <skill-dir>/scripts/measure-codebase.mjs --repo <worktree> --base <baseline-commit> --out <proof-dir>/final.json`
   - `node <skill-dir>/scripts/measure-codebase.mjs --compare <proof-dir>/baseline.json <proof-dir>/final.json`
3. Run a live end-to-end verification of the built app (following the repo's verification book; zero destructive or paid writes without owner approval). When UI is in scope, execute a live interactive browser walk and record a compact animated demo GIF/video plus step screenshots in `<proof-dir>/walk/`, keeping any real or test-account personal data strictly local.

**Done when:** full gates pass on `HEAD`, `--compare` and separated prod/test `numstat` are measured on `HEAD`, and the live verification completes with zero errors (plus a visually inspected demo recording when UI is in scope).

## Phase 6 — Append a Case Study & Guard Against Regrowth

1. Append a new **case study** under [`references/case-studies/`](references/case-studies/) using [`references/case-studies/case-study-template.md`](references/case-studies/case-study-template.md) and add one routing row to [`references/case-studies/index.md`](references/case-studies/index.md). Redact private hostnames, emails, client names, and secrets to neutral placeholders (such as `remote runner` or `sample tenant`) without inventing environment tiers or claiming real samples were synthetic, then verify with a grep scan across the new file.
2. Draft concrete anti-regrowth rules for the target repo's `AGENTS.md` / `CLAUDE.md` drawn from the exact **sediment** patterns found in this run (e.g., one canonical test file per owner, public-boundary tests only, exact assertions on negative controls, and an advisory `400` net new test-line PR cap). Propose these rules in your handoff; edit repo governance files only on explicit owner approval.

**Done when:** the new **case study** is indexed and passes a PII/secret grep check, all proof paths are linked, and the final report separates measured facts, replay-verified claims, modeled estimates, and unverified limits.

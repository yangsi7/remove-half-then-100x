# Case Study: `swiss-job-search-app` (2026-12-18)

- **Stack:** Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS v4, Supabase (hosted Postgres + RLS), Vitest 5.1.1 + `@vitest/coverage-v8`, `@react-pdf/renderer`, Claude CLI subscription runner, System-One ad-classifier API.
- **Scope:** Full-branch radical redesign in an isolated git worktree (`baseline → final`, including a dedicated 5-lane test-audit + unlocked-seam campaign).
- **Primary Levers Chosen:** Codebase subtraction (`10 → 0` cycles, N+1 DB & render latency) · 5-lane test subtraction + unlocked seams · LLM/grounding/classifier pipeline efficiency · Master-Detail + Studio UI/UX outcome steps.

## 1. Context & Baseline Diagnosis

A private invited-user Swiss job-search web app: users build a fact-grounded profile, pull and rank open job postings, generate fact-checked one-page CVs and cover letters, download PDFs, and track submitted applications.

Before the run, iterative PR-by-PR development had deposited heavy **sediment**:
- **Codebase:** `47,121` prod TS lines (`7,108` complexity), `10` circular dependency edges in `lib/`, `70` unused `knip` exports, `18` `jscpd` duplicate clones, dormant third-party job-feed/script integrations, `18` DB roundtrips for a single draft-CV download, and a `10.42 s` warm render on `/jobs` (`6,497` saved rows).
- **Tests:** `151` gate test files, `2,172` declarations (`13,398` expanded runtime cases), `59,992` tracked test lines + `818` support lines = **56.6% test+support ratio**, taking `29.7 s` standalone wall time (`56.1 s` full gates). Nearly `9,500` cases came from ten frozen per-iteration matcher snapshot files; other slowness came from `8` sequential Vitest subprocesses in `skip-gate.test.ts`, real `1 s` sleeps, an `8.06 s` duplicate DNS hang test, and brute-force PDF loops.
- **LLM & UI:** Package builds took `8` typical / `13` worst-case LLM turns using brittle text-parse retries; the ad classifier spent `2` HTTP calls + `2` DB writes per ad and only understood PM roles; core UI workflows took `146` modeled KLM-GOMS steps (`424.8 s`) with only `2` job cards visible above the fold on `/jobs` and `Facts` pushed `3,196 px` below the fold on `/profile`.

### Baseline vs Final Scorecard (Measured, Replay-Verified, or Modeled)

| Pillar | Metric | Baseline | Budget | Final | Delta | Basis |
|---|---|---:|---:|---:|---:|---|
| **Codebase** | Whole-repo prod TS lines / complexity (`scc`) | 47,121 / 7,108 | Net reduction | **44,467 / 6,409** | **-5.6% / -9.8%** | Measured |
| **Codebase** | Circular `lib/` edges (`depcruise`) | 10 | 0 | **0** | **-100%** | Measured |
| **Codebase** | `knip` hand-written unused prod exports | 70 | 0 | **0** *(1 generated DB export remains)* | **-100%** | Measured |
| **Codebase** | `jscpd` duplicate clones | 18 (234 L) | Reduce | **11 (132 L, 0.29%)** | **-38.9%** | Measured |
| **Codebase** | Draft CV DB roundtrips | 18 | < 6 | **4** | **-77.8%** | Code trace |
| **Codebase** | Warm `/jobs` render (6,497 rows) | 10.42 s | < 2 s | **1.36 s** (`1,358 ms`) | **7.66× faster** | Measured (live dev) |
| **Tests** | Gate test files / declarations / runtime cases | 151 / 2,172 / 13,398 | >= 30% decls / >= 50% cases | **112 / 1,197 / 1,934** | **-25.8% / -44.9% / -85.6%** | Measured |
| **Tests** | Tracked test+support line ratio (`git ls-files`) | 56.6% (60,810 L) | < 50% | **49.31% (45,365 L)** | **-7.3 pp (-15,445 L)** | Measured |
| **Tests** | Standalone test-suite wall time | 29.7 s (Vitest 28.88 s) | <= 15 s | **10.48 s** (Vitest **9.98 s**) | **2.83× faster** | Measured |
| **Tests** | Full gate suite wall time | 56.1 s | Faster | **39.21 s** | **-30%** | Measured |
| **Tests** | V8 Line / Branch / Function coverage | 89.44% / 82.54% / 87.20% | Within 2.0 pp | **89.68% / 82.68% / 87.22%** | **+0.24 / +0.14 / +0.02 pp** | Measured |
| **LLM** | Turns per package (typical / worst) | 8 / 13 | <= 4 / <= 6 | **3 / 5** | **2.67× / 2.60× fewer** | Replay eval (live LLM unverified) |
| **LLM** | Classifier calls & DB writes per ad | 2 HTTP / 2 DB | 1 / 1 | **1 HTTP / 1 DB** | **2.0× fewer** | Unit/replay (live API unverified) |
| **UI & UX** | Modeled outcome steps / KLM time (5 core outcomes) | 146 steps / 424.8 s | >= 5× fewer | **25 steps / 58.6 s** | **5.84× fewer / 7.25× faster** | Modeled |
| **UI & UX** | Shared UI primitives / `/jobs` above fold / `/profile` Facts Y | 4 / 2 cards / 3,196 px | Modern system / >= 6 rows / < 900 px | **14 / 8 rows / 657 px** | Above fold immediately | Measured |

**Separated `git diff --numstat --no-renames`:**
- **Test-audit + unlocked prod seams sub-range:** Production `72 files | +208 / -611 (net -403)` · Tests & fixtures `142 files | +14,590 / -30,885 (net -16,295)` · Tooling (`@vitest/coverage-v8`) `2 files | +77 / -2 (net +75)`.
- **Whole redesign branch:** Production `143 files | +16,784 / -18,331 (net -1,547)` · Tests & fixtures `152 files | +16,764 / -30,026 (net -13,262)` · Tooling/scripts `9 files | +85 / -651 (net -566)` → **-15,375 net lines deleted**.

## 2. Pillar 1 — Codebase Subtraction (What, Why, How)

- **What changed:** Purged dead scripts, a dormant third-party job-feed adapter, unused test doubles, and `50+` zero-reference exports. Extracted shared leaf modules `lib/shared/text.ts` and `lib/shared/pacer.ts`, eliminating all `10 → 0` circular edges in `lib/`. Collapsed bloated orchestrators (`linkedin-session`, `alert-mail`, `profile/commit`, `batch/run`, `ledger`) — cutting the top 6 bloated backend modules by `44%` (`10,469 → 5,863` lines). Reduced Draft CV DB roundtrips (`18 → 4`) and introduced a per-user postings snapshot cache cutting warm `/jobs` renders from `10.42 s → 1.36 s` (`7.66×` faster). Fixed the lone Turbopack build warning (`1 → 0`).
- **Why & how:** Installing `scc`, `knip`, `jscpd`, and `dependency-cruiser` on the baseline exposed exact targets instead of guessing. Breaking cycles before redesigning pipelines prevented circular rewrites when moving shared helpers (`str`/`list`/`field`, `asRaw`, `linkedInJobId`, `keyPart`, `mapConcurrent`).

## 3. Pillar 2 — Test Subtraction & Unlocked Seams (What, Why, How)

- **Root causes of test sediment:** Agents had added a new file for every PR or review round (ten frozen per-iteration matcher snapshot files, plus `*-review.test.ts`, `*-guards.test.ts`, `*-rewordings.test.ts`, `journey.test.ts`, `redesign.test.ts`) instead of adding table rows to the canonical owner's test file.
- **5-lane parallel partition:** All `151` gate test files were partitioned 1-to-1 by production owner (`lib/matching`, `lib/writer+grounding+own-words`, `lib/jobs`, `lib/profile+batch+ledger+classifier+ai+identity+first-setup`, `app+components+scripts+tests`). Five read-only auditors produced a `D/C/R` ledger with named **keepers** before five parallel workers executed cutovers with zero production edits in the test-cutover commit:
  - Lane 1 (`lib/matching`): `23 → 10` files (`10,132 → 357` cases, `4.55 s → 660 ms`); moved `wantedPlaces` tests to canonical owner `lib/profile/facts.test.ts`.
  - Lane 2 (`lib/writer`, `lib/grounding`, `lib/own-words`): `21 → 14` files (`build.test.ts` `5,395 L → 2,330 L`, `8.93 s → 2.17 s`).
  - Lane 3 (`lib/jobs`): `31 → 24` files (`9.01 s → 1.14 s`; removed duplicate `8.06 s` DNS hang and real `1 s` waits while keeping every SSRF/DNS contract).
  - Lane 4 (core `lib/`): `31 → 25` files (`9.76 s → 4.26 s`).
  - Lane 5 (`app/`, `components/`, `tests/`): `45 → 39` files (`17.06 s → 8.25 s`; merged `8` single-case `skip-gate` child-process fixtures into `1` multi-pattern fixture; moved `flag-places.test.ts` to `lib/writer/`).
- **Unlocked seams deleted (net `-403` prod lines, `0` regressions):** Pruning redundant tests exposed `28` dead production functions/shims/props (including dead matcher helpers, unused grounding shims, a dead fake-provider seam in `lib/ai/index.ts`, an unused RLS-bypass `serviceDb` helper, duplicate parsers, and a 1-line component shim), moved a `151`-line test fixture out of `app/setup/fixtures/` into `tests/fixtures/`, added a `WeakSet` font-warm cache in `cv-pdf.tsx`, and unexported ~90 test-only exports (`knip` hand-written unused exports/types `→ 0/0`). Deleting dead production code caused aggregate V8 coverage to finish **above baseline** (`+0.24 pp` lines, `+0.14 pp` branches).
- **Retained slow tests:** `tests/skip-gate.test.ts` (`~4 s`, sole end-to-end guard for the gate runner config), `components/package/cv-page.test.ts` & `cv-pdf.test.tsx` (`~10 s` critical path, real `@react-pdf/renderer` + `unpdf` glyph/layout proofs), and `lib/matching/kept-fits.test.ts` (`SCORER_VERSION` source hash).

## 4. Pillar 3 — 100x Multipliers (What, Why, How)

- **LLM, Grounding & Classifier Pipelines:**
  - Enabled native JSON schema `outputFormat` and per-stage `effort` routing (`low` for extraction, `high` for writing) on the Claude CLI subscription runner, eliminating text-parse retries.
  - Collapsed the package writer into a 3-stage cited pipeline (`analysis` carrying `letterPlan` → parallel `cv` + `letter` returning inline claims) cutting turns from `8 → 3` typical and `13 → 5` worst.
  - Unified two separate classifier calls into one unified call wired into `lib/jobs/pull.ts`, passing only a 3-field sanitized profile (roles, seniority, industry — zero PII) while preserving specialist scoring when no broader target exists.
  - Closed 3 adversarial grounding gaps (unitless numbers, French third-person voice, multi-save re-matching), enforced deterministic `isFormsOnly` precedence on profile extraction, made turn-1 transient batch failures retryable, and locked all contracts into `tests/eval/pipeline-eval.test.ts`.
- **UI & UX Compression:**
  - Established a Warm Alabaster / Obsidian / Alpine Sage design token system (`app/globals.css`, WCAG 1.4.11 `--input` contrast `1.43:1 → >=3.02:1`) and expanded `components/ui/` from `4 → 14` primitives.
  - Replaced stacked multi-page flows with a Master-Detail `/jobs` workspace (`8` rows above fold, `j/k/w/s` shortcuts, instant filter, inline Quick-paste popover), 3-pane Package Studio (Light PDF default, live side-by-side preview, queue stepper, one-click CV+Letter bundle download), single-row `/applications` outcome pills, and unified `/profile` bringing `Facts` from `3,196 px` below the fold up to `657 px` above the fold.

## 5. Failures, Surprises & False Greens Caught

| # | Category | Where | What Happened | How It Was Caught | Fix & Transferable Lesson |
|---|---|---|---|---|---|
| 1 | LLM runtime trap | `lib/ai/claude-subscription.ts` | Passing `--allowedTools ""` with native `outputFormat` blocked Claude's internal `StructuredOutput` tool | Independent code review | Explicitly allowlist `StructuredOutput` with `maxTurns: 3` whenever enabling CLI JSON schema output |
| 2 | Grounding bug | `lib/writer/package-check.ts` | Multi-save edits lost re-match anchors on the second save | Independent code review | Thread `prior` grounding cleanly across repeated saves and test a 2-save sequence |
| 3 | Privacy precedence | `lib/profile/extract.ts` | Model-supplied `use` could override deterministic form-only classification on sensitive identity fields | Independent code review | Enforce deterministic `isFormsOnly` precedence *after* schema parsing, never trust model permissions alone |
| 4 | False green (matcher) | `lib/jobs/save.test.ts` | Consolidating a test replaced `toEqual` with `toMatchObject`, letting stale `raw.fit` survive text edits undetected | Preservation Review B + Red Mutation M4 | Use exact `toEqual` whenever verifying a key was *dropped* |
| 5 | False green (physics) | `components/package/cv-pdf.test.tsx` | Thinning a 2×2 matrix to `[undefined, URL_90]` left no-photo header wrapping untested because `URL_90` measured `337 pt < 547 pt` | Preservation Review C (`fontkit` measurement) + Red Mutation M8 | Measure input width against the real threshold and assert `found.length > 1` (wrapped) |
| 6 | False green (wrong guard) | `lib/writer/letter-shape.test.ts` | Spanning-claim test failed via trailing-uncovered rule (`L65`) rather than the span-overlap check (`L62-63`) | Live Red Mutation M3 (survived first run!) | Put the red piece at paragraph end so trailing-uncovered returns true and *only* the span check guards it |
| 7 | False green (crash mask) | `app/(app)/jobs/[id]/package/actions.test.ts` | Asserting `reason: expect.any(String)` let a `TypeError` caught as `MSG.failed` pass as if `cvSchema` rejected it | Preservation Review C + Red Mutation M7 | Assert exact user-facing rejection reasons (`MSG.badDocs`) on negative controls |
| 8 | Coverage drop | `lib/classifier/batch.ts` | Deleting `domain.test.ts` left active CLI export `DOMAIN_JUDGE` and `AD_JUDGE.store` domain preservation untested (`-5.49 pp` branches) | Per-file V8 diff + Preservation Review B | Always check `scripts/` callers and per-file coverage deltas before deleting a suite |
| 9 | Denominator artifact | `lib/jobs/boards.ts` | Absorbing `str`/`list`/`field` from larger files turned 1 already-uncovered branch into `-5.56 pp` (`17/18`) on a small file | Per-file V8 diff + Preservation Review B | Inspect raw branch counts before mistaking a helper consolidation for a lost contract |
| 10 | Tooling / ESM | `@vitest/coverage-v8` | External `NODE_PATH` install failed inside Vitest worker threads (`ERR_MODULE_NOT_FOUND`) | First baseline coverage run | Install the coverage provider as a devDependency matching Vitest's exact major/minor version |
| 11 | Pre-commit hook | `lib/ledger/cv-fit.test.ts` | Literal dotted key `"cv.experience.0.bullets.1"` tripped `gitleaks` entropy heuristic | Subtraction commit | Construct synthetic test keys programmatically when literals trigger entropy scanners |
| 12 | Hash pin + formatter | `lib/matching/fit-record.ts` | Running Prettier on the classifier client changed a sha256 `SCORER_VERSION` pin | Full gate run | Always run the full gate suite *after* any formatting commit |
| 13 | Mobile overflow | `app/(app)/jobs/jobs-workspace.tsx` | Popovers overflowed right edge at `390 px` viewport | Independent visual review + Fix Verifier | Anchor mobile popovers full-width (`align="responsive"`) and verify live `inBounds: true` at `390 px` |

## 6. Preservation Review, Red Mutations & Live Walk

- **Independent reviewers:** Two rounds on Pillars 1–3 (Code Reviewer + Visual Designer + two Fix-Only Verifiers → `0` open blockers/majors) plus three fresh read-only Preservation Reviewers across all 5 test-audit lanes (`0` production regressions in the unlocked-seam sweep; `11` preservation gaps + `11` minor gaps restored).
- **Red mutations (`9/9` caught red, worktree restored clean):** `lib/matching/fit.ts:135` (`job-fit.test.ts`), `lib/writer/build.ts:428` (`build.test.ts`), `lib/writer/letter-shape.ts:62` (`letter-shape.test.ts`), `lib/jobs/save.ts:96` (`save.test.ts`), `lib/jobs/alert-mail.ts:619` (`alert-mail.test.ts`), `lib/classifier/batch.ts:57` (`batch.test.ts`), `lib/ledger/index.ts:246` (`actions.test.ts`), `components/package/cv-pdf.tsx:475` (`cv-pdf.test.tsx`), `components/package/cv-page.ts:201` (`cv-page.test.ts`).
- **Live walk & demo:** Executed read-only Playwright drive on a remote Linux runner against an isolated dev server: `5/5` stages passed (`sign-in`, `profile`, `jobs`, `package`, `applications`) with `0` console, page, or HTTP errors; rendered `960×600` animated GIF (`25.3 s`) and `1280×800` MP4 kept strictly local under `<proof-dir>/walk/`.
- **Honest unverified limits:** Full mutating 10-step E2E walk (scraping live job boards, running a live paid LLM writer build, marking a test-account job submitted) was intentionally not run; live `axe-core` ran cleanly (`0` violations) on `/sign-in` while signed-in pages were verified via token contrast math and live DOM/visual checks; KLM-GOMS step counts are modeled rather than timed with human subjects.

## 7. Anti-Regrowth Rules Proposed

1. **One canonical test file per production owner** (add table rows; avoid per-PR/per-round `*-review.test.ts`, `*-v3*.test.ts`, `*-guards.test.ts` files).
2. **Test through public seams only** (never export private helpers or fake provider switches solely for tests).
3. **Exact assertions on negative controls** (assert exact rejection reasons and `toEqual` shapes rather than `expect.any(String)` or loose `toMatchObject`).
4. **Advisory `400` net new test-line PR cap** (warn in CI when a PR adds > `400` net test/fixture lines or pushes tracked test+support lines past `50%`).

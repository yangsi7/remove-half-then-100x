# remove-half-then-100x

A living agent skill and zero-dependency `npx` toolkit for **subtracting codebase and test bloat without breaking a single product contract, then 100x-ing the app's highest-leverage outcomes with measured proof**.

Built around one core discipline:

1. **Subtract half the codebase first** — delete dead code, dormant adapters, circular imports, duplicate helpers, and bloated orchestrators before redesigning anything.
2. **Subtract half the tests (and the unlocked production seams they kept alive)** — cut test sediment and slow harness redundancy for faster CI that catches *more* regressions for *less* maintenance cost, proven by per-file coverage, independent preservation review, and live **red mutations**.
3. **100x the highest-leverage product outcomes** — collapse LLM pipeline turns/cost, crush hot-path latency/N+1 queries, and compress UI/UX **outcome steps** while keeping the net architecture simpler than baseline.

---

## Install

### Recommended (one command via `npx` — installs skill + companion skills + checks CLI tools)

```bash
npx github:yangsi7/remove-half-then-100x
```

What this single command does:
- Copies the bundled skills (`remove-half-then-100x` + MIT-adapted `test-audit`) cleanly into `~/.agents/skills/` (never leaving broken symlinks into an ephemeral `_npx` cache) and links them into every detected coding-agent directory on your machine (Claude Code, Codex, Cursor, OpenCode, Gemini CLI, Windsurf).
- Automatically pulls upstream companion skills via `npx skills add`:
  - `codebase-design` and `domain-modeling` from [`mattpocock/skills`](https://github.com/mattpocock/skills) (MIT)
  - `impeccable` from [`pbakaus/impeccable`](https://github.com/pbakaus/impeccable) (Apache-2.0)
- Checks which optional static-analysis CLIs (`scc`, `knip`, `jscpd`, `depcruise`, `ruff`, `vulture`, `golangci-lint`, `ffmpeg`) are already installed.

Useful flags:

```bash
npx github:yangsi7/remove-half-then-100x --project                # install into current repo (.agents/skills + project agent dirs)
npx github:yangsi7/remove-half-then-100x --no-ui                  # backend/CLI project: skip pbakaus/impeccable
npx github:yangsi7/remove-half-then-100x --no-deps                # install bundled skills only (offline / air-gapped)
npx github:yangsi7/remove-half-then-100x --agent claude,cursor    # target specific agent directories
npx github:yangsi7/remove-half-then-100x --dry-run                # preview every file, link, and command without writing
npx github:yangsi7/remove-half-then-100x --check                  # inspect installed skills and available analysis CLIs
```

### Alternative: install directly with Vercel's `skills` CLI

Because this repo follows the standard `skills/<name>/SKILL.md` layout, `npx skills add` works natively too:

```bash
npx skills add yangsi7/remove-half-then-100x
npx skills add mattpocock/skills --skill codebase-design --skill domain-modeling
npx skills add pbakaus/impeccable --skill impeccable   # optional: for UI/frontend projects
```

> **Note:** `remove-half-then-100x` uses `disable-model-invocation: true`, so it adds **zero always-on context overhead** until you explicitly invoke `/remove-half-then-100x`.

---

## Companion Skills Architecture

`remove-half-then-100x` orchestrates specialist skills rather than duplicating their prose:

| Skill | Source | License | How Installed | Role in the 7 Phases |
|---|---|---|---|---|
| `remove-half-then-100x` | Bundled (`skills/remove-half-then-100x`) | MIT | Copied by installer | 7-phase workflow, `GLOSSARY.md`, `measure-codebase.mjs`, living case-study index |
| `test-audit` | Bundled (`skills/test-audit`, adapted from [OpenClaw](https://github.com/openclaw/openclaw/tree/main/.agents/skills/test-audit)) | MIT | Copied by installer *(avoids cloning the full OpenClaw monorepo)* | Phase 2 Campaign Mode lane partitioning, `R/F/C/D` ledger, per-file coverage diff & mutations |
| `codebase-design` | [`mattpocock/skills`](https://github.com/mattpocock/skills) | MIT | Auto-pulled via `npx skills add` | Phase 1 deep modules, narrow interfaces, seam placement |
| `domain-modeling` | [`mattpocock/skills`](https://github.com/mattpocock/skills) | MIT | Auto-pulled via `npx skills add` | Phase 1 canonical domain glossary & collapsing duplicate domain concepts |
| `impeccable` | [`pbakaus/impeccable`](https://github.com/pbakaus/impeccable) | Apache-2.0 | Auto-pulled via `npx skills add` *(skip with `--no-ui`)* | Phase 3 UI/UX visual craft, hierarchy, contrast, anti-slop polish |

Have your own private or team design-system skill? Phase 3 automatically honors `impeccable` **or** your project's own installed design-system skill without requiring private rules in this repo.

---

## What Types of Projects Does This Work For?

Not every repository benefits from `remove-half-then-100x`. Use this matrix before running it:

| Project Type | Fit | Why & What to Adapt |
|---|---|---|
| **Existing web apps & SaaS products** (Next.js, React, Vue, Svelte, Rails, Django, FastAPI, Express) | **Best fit** | All three pillars hit hard: dead code/cycles, bloated CI tests, DB/API latency, and UI outcome steps. |
| **APIs, backend services & CLI tools** (TS/JS, Python, Go, Rust, Java, C#, Ruby, PHP, Elixir) | **Best fit** | Run with `--no-ui`; focus Phase 3 on hot-path latency, DB roundtrips, memory/throughput, or CLI ergonomics. |
| **LLM / AI agent pipelines** | **Best fit** | Huge gains replacing multi-turn text-parse loops with native structured outputs, effort routing, call consolidation, and deterministic evals. |
| **Large monorepos** | **Good fit (scoped)** | Scope Phase 0–5 to one package or subsystem at a time rather than the entire monorepo in one branch. |
| **Mobile / native apps** (Swift, Kotlin, React Native, Flutter) | **Partial fit** | Phases 0–4 work cleanly; swap Phase 5's browser walk for an iOS Simulator / Android Emulator walk. |
| **Greenfield prototypes & brand-new repos** | **Not a fit** | Nothing to subtract yet — build and validate the core product first. |
| **Static marketing sites with no test suite** | **Not a fit** | Use `impeccable` directly for UI/design upgrades instead of a 7-phase subtraction campaign. |
| **Throwaway scripts, notebooks & embedded firmware without automated tests** | **Not a fit** | Phase 2 & Phase 4 depend on a reproducible automated test suite and coverage/mutation checks. |

### Explicit Blind Spots

- **Non-code contract surfaces:** Unit-test line/branch coverage is blind to **SQL/RLS policies, DB migrations, auth middleware rules, Terraform/IaC, and GPU shaders**. Phase 2 explicitly requires manual/integration contract checks on those surfaces rather than trusting unit coverage.
- **Per-file denominator artifacts:** Moving shared helpers from a large file into a small leaf file can make an unchanged uncovered branch look like a `> 5 pp` drop; always inspect raw branch counts before adding redundant tests.

---

## What `scripts/measure-codebase.mjs` Measures

The bundled measurement script (`skills/remove-half-then-100x/scripts/measure-codebase.mjs`) is zero-dependency Node ESM (`>= 20`) and works out of the box across multi-language git repositories:

- **26 tracked code extensions classified via `git ls-files -z`:**
  - JS/TS: `.ts`, `.tsx`, `.mts`, `.cts`, `.js`, `.jsx`, `.mjs`, `.cjs`, `.vue`, `.svelte`
  - Systems & Backend: `.py`, `.go`, `.rs`, `.rb`, `.java`, `.kt`, `.swift`, `.cs`, `.cpp`, `.cc`, `.c`, `.h`, `.hpp`, `.php`, `.ex`, `.exs`
- **4-bucket accounting (`prod`, `test`, `support`, `tooling`):**
  - Reports tracked implementation lines, test lines, test-support/fixture lines, `testSupportRatioPct`, and `byExtension` language breakdown.
  - Supports repeatable `--support-pattern <regex>` so repos with custom fixture or golden-data naming outside standard `fixtures/`/`testdata/` folders are bucketed accurately.
- **Rename-proof separated diffs:**
  - `--base <commit>` runs `git diff --numstat --no-renames -z <base>..HEAD` so production deletions are never conflated with test/fixture or config edits.
- **Exact-population complexity (`scc`):**
  - When `scc` is installed, runs `scc --format json --by-file` and filters strictly to the tracked `impl` file set — preventing untracked dot-directories (`.claude/`, `.agents/`, `.cursor/`) from inflating LOC or complexity.
- **13 auto-detected analysis & test tools** (scans `node_modules/.bin`, `.venv/bin`, `venv/bin`, and `PATH`):
  - `scc`, `knip`, `jscpd`, `depcruise`, `vitest`, `jest`, `pytest`, `go`, `cargo`, `ruff`, `vulture`, `golangci-lint`, `ffmpeg`
- **Before/after scorecards:**
  - `--compare before.json after.json` prints a ready-to-paste Markdown delta table plus separated `numstat` totals.

```bash
# Baseline snapshot
node ~/.agents/skills/remove-half-then-100x/scripts/measure-codebase.mjs \
  --repo . --out .remove-half/baseline.json

# Final snapshot + separated diff from baseline commit
node ~/.agents/skills/remove-half-then-100x/scripts/measure-codebase.mjs \
  --repo . --base <baseline-sha> --out .remove-half/final.json

# Print Markdown before-vs-after scorecard
node ~/.agents/skills/remove-half-then-100x/scripts/measure-codebase.mjs \
  --compare .remove-half/baseline.json .remove-half/final.json
```

---

## A Living Skill: Designed to Evolve Over Time

`remove-half-then-100x` is intentionally **not a static prompt**. Every real overhaul uncovers stack-specific traps — a CLI flag that silently blocks structured output, a loose assertion matcher that turns a negative control into a false green, a formatter that invalidates a source hash, or a subtle denominator coverage artifact.

Phase 6 closes every run by appending a sanitized, zero-PII **case study** to [`skills/remove-half-then-100x/references/case-studies/`](skills/remove-half-then-100x/references/case-studies/) (using [`case-study-template.md`](skills/remove-half-then-100x/references/case-studies/case-study-template.md)) and adding one routing row to [`index.md`](skills/remove-half-then-100x/references/case-studies/index.md). Future agents consult only the case studies matching their stack and failure modes, compounding institutional memory across projects without bloating context.

### Shared Vocabulary (`GLOSSARY.md`)

Every plan, ledger, review, and case study uses the 10 canonical terms defined in [`skills/remove-half-then-100x/GLOSSARY.md`](skills/remove-half-then-100x/GLOSSARY.md): **Subtraction**, **Unlocked seam**, **Sediment**, **Keeper**, **False green**, **Preservation gap**, **Red mutation**, **Budget**, **Outcome step**, and **Case study**.

---

## Proven Results

### Case Study #1 — [`swiss-job-search-app`](skills/remove-half-then-100x/references/case-studies/2026-12-18-swiss-job-search-app.md) (Next.js 16 · TypeScript · Supabase · Vitest · LLM Pipelines)

| Pillar | Metric | Baseline | Final | Delta |
|---|---|---:|---:|---:|
| **Codebase** | Net lines across branch (`prod` / `test` / `tooling`) | — | **-15,375 L** | `-1,547` prod · `-13,262` test · `-566` tooling |
| **Codebase** | Circular `lib/` edges / hand-written unused `knip` exports | `10` / `70` | **`0` / `0`** | `-100%` |
| **Codebase** | Warm `/jobs` render (`6,497` rows) / Draft CV DB roundtrips | `10.42 s` / `18` | **`1.36 s` / `4`** | **`7.66×` faster** / `-77.8%` |
| **Tests** | Gate files / declarations / expanded runtime cases | `151` / `2,172` / `13,398` | **`112` / `1,197` / `1,934`** | **`-25.8%` / `-44.9%` / `-85.6%`** |
| **Tests** | Standalone test wall time / V8 Line & Branch coverage | `29.7 s` (`89.44%` / `82.54%`) | **`10.48 s` (`89.68%` / `82.68%`)** | **`2.83×` faster**, coverage **up** (`+0.24` / `+0.14 pp`) |
| **LLM** | Turns per package (typical / worst) / Classifier calls per ad | `8` / `13` · `2 HTTP` | **`3` / `5` · `1 HTTP`** | **`2.67×` fewer turns** · **`2×` fewer calls** (replay eval) |
| **UI & UX** | Modeled KLM-GOMS steps across 5 core outcomes | `146` steps (`424.8 s`) | **`25` steps (`58.6 s`)** | **`5.84×` fewer steps** (modeled) |
| **Preservation** | Live red mutations caught / Live browser walk errors | — | **`9/9` caught · `5/5` pass (`0` errors)** | `13` failure modes & false greens documented |

### Skill Eval Benchmark (`evals/evals.json`, 3 spoiler-free scenarios, 17 expectations)

- **With `remove-half-then-100x`:** `100.0% ± 0%` (`17/17` expectations passed)
- **Without skill (baseline):** `18.1% ± 20%` mean across 3 evals (`3/17` expectations passed, `17.6%` pooled)
- **Delta:** **`+82 percentage points`**

---

## Inspiration & Lineage

`remove-half-then-100x` combines ideas from builders pushing agentic engineering past timid incremental edits:

- **Lauren Tan ([`@poteto`](https://github.com/poteto), `pstack`)** — the *subtract before you add* principle and "delusional prompting" (asking an agent to cut half the code without breaking functionality, or chase 100x speedups, so it has to sculpt real seams instead of tidying at the margins).
- **Theo Browne ([`@t3dotgg`](https://github.com/t3dotgg))** — amplifying and stress-testing delusional prompts in practice, pairing wildly ambitious targets with self-defined verification harnesses and aggressive test-suite pruning.
- **Matt Pocock ([`@mattpocock`](https://github.com/mattpocock), [`mattpocock/skills`](https://github.com/mattpocock/skills))** — `codebase-design` (deep modules with narrow seams) and `domain-modeling` (`GLOSSARY.md`) so subtraction simplifies the domain instead of scattering it.
- **OpenClaw ([`openclaw/openclaw`](https://github.com/openclaw/openclaw))** — Campaign-Mode `test-audit` for disciplined, coverage-bounded test subtraction and unlocked-seam deletion.
- **Paul Bakaus ([`@pbakaus`](https://github.com/pbakaus), [`pbakaus/impeccable`](https://github.com/pbakaus/impeccable))** — anti-slop UI craft and visual hierarchy when multiplying frontend outcomes.

---

## Contributing Case Studies & Stack Detectors

Pull requests are welcome — especially:
1. **New sanitized case studies** from real runs (Python, Go, Rust, Rails, mobile, monorepos). Before opening a PR:
   - Follow [`case-study-template.md`](skills/remove-half-then-100x/references/case-studies/case-study-template.md) and add one row to [`index.md`](skills/remove-half-then-100x/references/case-studies/index.md).
   - Redact all secrets, hostnames, emails, client/company names, and personal data to neutral placeholders (never fabricate environment tiers or claim real rows were synthetic).
   - Separate production lines from test/support lines and document every false green, surviving mutation, and honest unverified limit.
2. **New language/tool detectors** in `scripts/measure-codebase.mjs` with unit tests in `test/measure-codebase.test.mjs`.

Run the zero-dependency test suite locally:

```bash
npm test
```

## License

MIT — see [`LICENSE`](LICENSE) and [`NOTICE.md`](NOTICE.md) for bundled and upstream companion credits.

# Case Studies Index

Load only the case studies whose stack, architecture, or failure modes match your target repo. Each study documents **what** changed, **why** it mattered, **how** it was executed, every **failure and false green** caught, and honest measured outcomes.

| Case Study | Stack & Domain | Highest-Leverage Pillars | Key Headline Outcomes | Failure Modes to Watch For |
|---|---|---|---|---|
| [`2026-12-18-swiss-job-search-app.md`](2026-12-18-swiss-job-search-app.md) | Next.js 16, React 19, TypeScript, Supabase, Vitest, Claude CLI + System-One classifier LLM pipelines | Codebase subtraction (`10 → 0` cycles), 5-lane test subtraction + unlocked seams, LLM turns (`8 → 3`) & 1-call classifier, Master-Detail + Studio UI (`5.84×` fewer steps) | `-15,375` net lines (`-1,547` prod / `-13,262` test); suite `29.7 s → 10.48 s`; V8 coverage `+0.24 pp` lines / `+0.14 pp` branches; warm `/jobs` `7.66×` faster; `9/9` red mutations caught | Native `StructuredOutput` tool allowlist; `toMatchObject` / `expect.any(String)` / measured-width false greens; wrong-guard red-mutation survival; formatter-sensitive source hashes; denominator coverage artifacts |

When appending a new case study at the end of a run, copy [`case-study-template.md`](case-study-template.md), scrub all secrets and personal data, save as `YYYY-MM-DD-<repo-slug>.md`, and add one row above.

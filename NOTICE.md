# Third-Party Notices

This repository bundles one MIT-adapted companion skill (`skills/test-audit`) and installs three upstream companion skills from their own public repositories via `npx skills add`.

## 1. Bundled Companion Skill: `test-audit` (Adapted from OpenClaw)

- **Upstream source:** https://github.com/openclaw/openclaw/tree/main/.agents/skills/test-audit
- **License:** MIT License
- **Copyright:** Copyright (c) 2026 OpenClaw Foundation
- **Adaptation:** `skills/test-audit/` adapts OpenClaw's `test-audit` skill into a self-contained two-mode workflow (`SKILL.md`, `references/campaign.md`, `references/coverage.md`) with target-driven campaign budgets, per-file coverage diffing, unlocked-seam deletion, and red-mutation spot checks. It is bundled here so users do not need to shallow-clone the full `openclaw/openclaw` monorepo during installation.

### OpenClaw MIT License

```text
MIT License

Copyright (c) 2026 OpenClaw Foundation

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## 2. External Companion Skills Installed at Runtime

These skills are **not** vendored in this repository; `bin/install.mjs` installs them directly from their upstream GitHub repositories via `npx skills add`:

### `codebase-design` and `domain-modeling` (`mattpocock/skills`)

- **Repository:** https://github.com/mattpocock/skills
- **License:** MIT License (Copyright (c) 2026 Matt Pocock)
- **Used for:** Deep-module seam design (Phase 1) and canonical domain glossaries (Phase 1 & `GLOSSARY.md` format).

### `impeccable` (`pbakaus/impeccable`)

- **Repository:** https://github.com/pbakaus/impeccable
- **License:** Apache-2.0 License
- **Used for:** Optional frontend/UI craft, visual hierarchy, accessibility, and anti-slop polish (Phase 3 when UI is a chosen pillar; skip with `--no-ui`).

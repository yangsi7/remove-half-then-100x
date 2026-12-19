# Remove Half, Then 100x

Vocabulary for subtracting codebase and test sediment before multiplying product outcomes. Use these exact terms across plans, ledgers, reviews, and case studies so every agent checks the same invariants.

## Language

### Subtraction

**Subtraction**:
Deleting code, abstractions, dependencies, or tests while keeping every real product contract intact or stronger.
_Avoid_: cleanup, refactoring, tidying

**Unlocked seam**:
A production export, fake provider switch, shim, or fixture whose only remaining callers were tests removed during subtraction.
_Avoid_: test hook, leftover export, test-only helper

**Sediment**:
Accumulated per-PR patches, historical migration scripts, or append-only test snapshots that persist because adding feels safer than deleting.
_Avoid_: tech debt, legacy clutter

### Testing & Preservation

**Keeper**:
The single canonical test file or test case that owns independent behavioral proof of a contract after a redundant layer is retired.
_Avoid_: surviving test, remaining suite

**False green**:
A test or negative control that still passes when the contract it claims to guard is broken.
_Avoid_: weak test, flaky pass

**Preservation gap**:
A distinct user-visible contract, security boundary, parser branch, or failure mode that lost its last independent test proof during subtraction.
_Avoid_: coverage dip, missing test

**Red mutation**:
A deliberate single-line breakage in a production owner used to verify that its keeper catches regressions.
_Avoid_: sanity check, manual test

**Budget**:
The numerical targets and per-file coverage tolerances fixed in writing on a pinned baseline commit before any file is edited.
_Avoid_: goal, rough target

### 100x Outcomes & Learning

**Outcome step**:
One discrete human action (click, navigation, form submission, or context switch) required to complete a core product job.
_Avoid_: interaction, UX friction

**Case study**:
A sanitized post-run diagnostic record capturing measured budgets, changes, failures, and honest unverified limits for future runs.
_Avoid_: postmortem, write-up, summary

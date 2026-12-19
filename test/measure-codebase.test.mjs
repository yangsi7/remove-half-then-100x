import assert from "node:assert/strict"
import { execFileSync, spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { describe, it } from "node:test"
import { fileURLToPath } from "node:url"
import {
  classifyFile,
  formatComparison,
  measureSnapshot,
} from "../skills/remove-half-then-100x/scripts/measure-codebase.mjs"

const __dirname = dirname(fileURLToPath(import.meta.url))
const SCRIPT = resolve(__dirname, "..", "skills", "remove-half-then-100x", "scripts", "measure-codebase.mjs")

function git(cwd, ...args) {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: "Test Bot",
      GIT_AUTHOR_EMAIL: "test@example.com",
      GIT_COMMITTER_NAME: "Test Bot",
      GIT_COMMITTER_EMAIL: "test@example.com",
    },
  }).trim()
}

describe("scripts/measure-codebase.mjs", () => {
  it("classifies multi-language prod, test, support, tooling, nested app dirs, and --support-pattern cleanly", () => {
    // Production code (including nested docs/ and scripts/ app modules!)
    assert.equal(classifyFile("src/billing/charge.ts"), "prod")
    assert.equal(classifyFile("api/handlers.py"), "prod")
    assert.equal(classifyFile("cmd/server/main.go"), "prod")
    assert.equal(classifyFile("app/docs/page.tsx"), "prod")
    assert.equal(classifyFile("src/scripts/runner.ts"), "prod")
    assert.equal(classifyFile("src/latest.java"), "prod")

    // Multi-language tests (JS/TS, Python, Go, Java, Ruby, singular test/ & spec/)
    assert.equal(classifyFile("src/billing/charge.test.ts"), "test")
    assert.equal(classifyFile("test/billing.js"), "test")
    assert.equal(classifyFile("tests/test_handlers.py"), "test")
    assert.equal(classifyFile("api/test_handlers.py"), "test")
    assert.equal(classifyFile("cmd/server/main_test.go"), "test")
    assert.equal(classifyFile("src/test/java/com/acme/BillingTest.java"), "test")
    assert.equal(classifyFile("src/BillingTests.cs"), "test")
    assert.equal(classifyFile("spec/models/user_spec.rb"), "test")

    // Support & fixtures (including non-code data inside tests/)
    assert.equal(classifyFile("tests/fixtures/invoices.json"), "support")
    assert.equal(classifyFile("tests/sample.json"), "support")
    assert.equal(classifyFile("__mocks__/stripe.ts"), "support")

    // Root tooling & docs
    assert.equal(classifyFile("scripts/release.mjs"), "tooling")
    assert.equal(classifyFile("docs/guide.md"), "tooling")
    assert.equal(classifyFile("README.md"), "tooling")
    assert.equal(classifyFile("package.json"), "tooling")

    // No hardcoded project-specific pattern remains: arbitrary names default to prod unless --support-pattern is given
    assert.equal(classifyFile("src/custom-golden-v2.ts"), "prod")
    assert.equal(classifyFile("src/custom-golden-v2.ts", [/custom-golden-v\d+/i]), "support")
  })

  it("captures snapshot, byExtension, exact scc population (including src/build/), rename-proof separated numstat via git mv, and comparison table", () => {
    const dir = mkdtempSync(join(tmpdir(), "rh100x-measure-"))
    try {
      git(dir, "init", "-b", "main")
      mkdirSync(join(dir, "src", "build"), { recursive: true })
      mkdirSync(join(dir, "tests", "fixtures"), { recursive: true })
      mkdirSync(join(dir, "scripts"), { recursive: true })
      mkdirSync(join(dir, ".claude"), { recursive: true })

      writeFileSync(join(dir, "src", "app.ts"), "export function add(a: number, b: number) {\n  return a + b\n}\n")
      writeFileSync(join(dir, "src", "build", "plan.ts"), "export const step = 1\n")
      writeFileSync(join(dir, "src", "fixture-in-prod.ts"), "export const seed = { id: 1 }\nexport const seed2 = 2\n")
      writeFileSync(join(dir, "src", "worker.py"), "def run():\n    return 42\n")
      writeFileSync(join(dir, "src", "app.test.ts"), "import { add } from './app'\nif (add(1, 2) !== 3) throw new Error('bad')\n")
      writeFileSync(join(dir, "tests", "fixtures", "sample.json"), '{"ok": true}\n')
      writeFileSync(join(dir, "scripts", "check.mjs"), "console.log('ok')\n")
      // Untracked dot-dir file must NEVER pollute tracked counts or sccProd
      writeFileSync(join(dir, ".claude", "scratch.ts"), "export const noise = 1\n".repeat(50))

      git(dir, "add", "src", "tests", "scripts")
      git(dir, "commit", "-m", "baseline")
      const baseSha = git(dir, "rev-parse", "--short", "HEAD")

      const beforePath = join(dir, "before.json")
      const beforeRaw = execFileSync(process.execPath, [SCRIPT, "--repo", dir, "--out", beforePath], {
        encoding: "utf8",
      })
      const before = JSON.parse(beforeRaw)
      assert.equal(before.trackedCode.impl.files, 4)
      assert.equal(before.trackedCode.impl.lines, 8)
      assert.equal(before.trackedCode.test.files, 1)
      assert.equal(before.trackedCode.support.files, 1)
      assert.equal(before.trackedCode.tooling.files, 1)
      assert.deepEqual(before.trackedCode.byExtension[".ts"], { files: 3, lines: 6 })
      assert.deepEqual(before.trackedCode.byExtension[".py"], { files: 1, lines: 2 })
      if (before.sccProd) {
        // Must include nested src/build/plan.ts and exclude untracked .claude/scratch.ts
        assert.equal(before.sccProd.files, 4)
      }

      // Real git mv moving a fixture out of prod into tests/fixtures/ (catches missing --no-renames!)
      git(dir, "mv", "src/fixture-in-prod.ts", "tests/fixtures/moved-seed.ts")
      writeFileSync(join(dir, "src", "app.test.ts"), "if (1 + 1 !== 2) throw new Error('x')\n")
      git(dir, "add", "-A", "src", "tests")
      git(dir, "commit", "-m", "move fixture out of prod and shrink test")

      const afterPath = join(dir, "after.json")
      const afterRaw = execFileSync(
        process.execPath,
        [SCRIPT, "--repo", dir, "--base", baseSha, "--out", afterPath],
        { encoding: "utf8" }
      )
      const after = JSON.parse(afterRaw)
      assert.equal(after.trackedCode.impl.files, 3)
      assert.equal(after.diffFromBase.buckets.prod.deleted, 2)
      assert.equal(after.diffFromBase.buckets.prod.net, -2)
      assert.equal(after.diffFromBase.buckets.support.added, 2)
      assert.equal(after.diffFromBase.buckets.support.net, 2)
      assert.equal(after.diffFromBase.buckets.test.net, -1)

      const table = execFileSync(process.execPath, [SCRIPT, "--compare", beforePath, afterPath], {
        encoding: "utf8",
      })
      assert.match(table, /Tracked prod code lines/)
      assert.match(table, /Separated `git diff --numstat --no-renames/)
      assert.ok(readFileSync(beforePath, "utf8").includes(baseSha))

      const direct = formatComparison(measureSnapshot(dir, null), after)
      assert.match(direct, /Test\+Support ratio/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it("exits with status 2 on invalid --base, invalid --support-pattern, missing/malformed --compare JSON, or empty git repo", () => {
    const dir = mkdtempSync(join(tmpdir(), "rh100x-err-"))
    try {
      git(dir, "init", "-b", "main")
      const noCommits = spawnSync(process.execPath, [SCRIPT, "--repo", dir], { encoding: "utf8" })
      assert.equal(noCommits.status, 2)
      assert.match(noCommits.stderr, /no commits yet/)

      writeFileSync(join(dir, "a.ts"), "export const a = 1\n")
      git(dir, "add", "a.ts")
      git(dir, "commit", "-m", "init")

      const badBase = spawnSync(process.execPath, [SCRIPT, "--repo", dir, "--base", "does-not-exist"], {
        encoding: "utf8",
      })
      assert.equal(badBase.status, 2)
      assert.match(badBase.stderr, /Invalid --base/)

      const badRegex = spawnSync(process.execPath, [SCRIPT, "--repo", dir, "--support-pattern", "[unclosed"], {
        encoding: "utf8",
      })
      assert.equal(badRegex.status, 2)
      assert.match(badRegex.stderr, /Invalid --support-pattern/)

      const missingFile = spawnSync(process.execPath, [SCRIPT, "--compare", join(dir, "a.json"), join(dir, "b.json")], {
        encoding: "utf8",
      })
      assert.equal(missingFile.status, 2)
      assert.match(missingFile.stderr, /Snapshot file not found/)

      writeFileSync(join(dir, "bad.json"), "{not-json", "utf8")
      const malformed = spawnSync(process.execPath, [SCRIPT, "--compare", join(dir, "bad.json"), join(dir, "bad.json")], {
        encoding: "utf8",
      })
      assert.equal(malformed.status, 2)
      assert.match(malformed.stderr, /Invalid JSON snapshot/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

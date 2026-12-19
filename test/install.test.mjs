import assert from "node:assert/strict"
import { execFileSync, spawnSync } from "node:child_process"
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, it } from "node:test"
import {
  BUNDLED_SKILLS,
  PACKAGE_ROOT,
  buildCompanionCommands,
  parseArgs,
  runInstall,
} from "../bin/install.mjs"

function makeTempDir(prefix) {
  return mkdtempSync(join(tmpdir(), prefix))
}

describe("bin/install.mjs", () => {
  it("parses flags and rejects unknown, empty, or conflicting options with exitCode 2", () => {
    const defaults = parseArgs([])
    assert.equal(defaults.scope, "global")
    assert.equal(defaults.deps, true)
    assert.equal(defaults.ui, true)
    assert.equal(defaults.dryRun, false)

    const custom = parseArgs(["--project", "--no-ui", "--agent", "claude,cursor", "--copy", "--dry-run"])
    assert.equal(custom.scope, "project")
    assert.equal(custom.ui, false)
    assert.deepEqual(custom.agents, ["claude", "cursor"])
    assert.equal(custom.copy, true)
    assert.equal(custom.dryRun, true)

    assert.throws(() => parseArgs(["--unknown-flag"]), (err) => err.exitCode === 2)
    assert.throws(() => parseArgs(["--agent", "madeup"]), (err) => err.exitCode === 2)
    assert.throws(() => parseArgs(["--agent=,,,"]), (err) => err.exitCode === 2)
    assert.throws(() => parseArgs(["--agent=bogus,none"]), (err) => err.exitCode === 2)
    assert.throws(() => parseArgs(["--agent=none,claude"]), (err) => err.exitCode === 2)
    assert.throws(() => parseArgs(["--dir"]), (err) => err.exitCode === 2)
  })

  it("dry-run writes zero files and reports both bundled skills and external companion commands", () => {
    const home = makeTempDir("rh100x-dry-home-")
    const cwd = makeTempDir("rh100x-dry-cwd-")
    try {
      mkdirSync(join(home, ".claude"), { recursive: true })
      const lines = []
      const res = runInstall(parseArgs(["--dry-run"]), {
        home,
        cwd,
        log: (m) => lines.push(m),
      })
      assert.equal(res.ok, true)
      assert.equal(existsSync(join(home, ".agents", "skills")), false)
      assert.equal(existsSync(join(home, ".claude", "skills")), false)
      assert.ok(res.actions.some((a) => a.kind === "companion" && a.repo === "mattpocock/skills"))
      assert.ok(res.actions.some((a) => a.kind === "companion" && a.repo === "pbakaus/impeccable"))
    } finally {
      rmSync(home, { recursive: true, force: true })
      rmSync(cwd, { recursive: true, force: true })
    }
  })

  it("installs bundled skills as durable copies in .agents/skills, links agent dirs (including symlinked dotfiles), and preserves local case studies on upgrade", () => {
    const home = makeTempDir("rh100x-global-home-")
    const dotfiles = makeTempDir("rh100x-dotfiles-")
    const cwd = makeTempDir("rh100x-global-cwd-")
    try {
      mkdirSync(join(dotfiles, "claude"), { recursive: true })
      if (process.platform !== "win32") {
        symlinkSync(join(dotfiles, "claude"), join(home, ".claude"), "dir")
      } else {
        mkdirSync(join(home, ".claude"), { recursive: true })
      }
      mkdirSync(join(home, ".cursor"), { recursive: true })

      const first = runInstall(parseArgs(["--no-deps"]), { home, cwd, log: () => {} })
      assert.equal(first.ok, true)

      const realPkgRoot = realpathSync(PACKAGE_ROOT)
      for (const skill of BUNDLED_SKILLS) {
        const canonical = join(home, ".agents", "skills", skill)
        assert.equal(lstatSync(canonical).isDirectory(), true)
        assert.equal(lstatSync(canonical).isSymbolicLink(), false)
        assert.equal(existsSync(join(canonical, "SKILL.md")), true)

        for (const agentDir of [".claude", ".cursor"]) {
          const linkPath = join(home, agentDir, "skills", skill)
          assert.equal(existsSync(join(linkPath, "SKILL.md")), true)
          const resolvedLink = realpathSync(linkPath)
          assert.equal(resolvedLink, realpathSync(canonical))
          assert.equal(resolvedLink.startsWith(realPkgRoot), false)
          if (process.platform !== "win32") {
            assert.equal(lstatSync(linkPath).isSymbolicLink(), true)
          }
        }
      }

      assert.equal(existsSync(join(home, ".codex")), false)

      // Append a user case study & index.md row, then reinstall to prove upgrades never wipe user case studies
      const casesDir = join(home, ".agents", "skills", "remove-half-then-100x", "references", "case-studies")
      const customStudy = join(casesDir, "2027-01-15-my-api.md")
      writeFileSync(customStudy, "# Case Study: my-api (2027-01-15)\n", "utf8")
      const indexPath = join(casesDir, "index.md")
      const customRow = "| [`2027-01-15-my-api.md`](2027-01-15-my-api.md) | Go API | Latency | -50% LOC | None |"
      writeFileSync(indexPath, `${readFileSync(indexPath, "utf8")}\n${customRow}\n`, "utf8")

      const second = runInstall(parseArgs(["--no-deps"]), { home, cwd, log: () => {} })
      assert.equal(second.ok, true)
      assert.equal(existsSync(customStudy), true)
      assert.match(readFileSync(customStudy, "utf8"), /my-api/)
      assert.match(readFileSync(indexPath, "utf8"), /2027-01-15-my-api\.md/)
    } finally {
      rmSync(home, { recursive: true, force: true })
      rmSync(dotfiles, { recursive: true, force: true })
      rmSync(cwd, { recursive: true, force: true })
    }
  })

  it("refuses to overwrite unrelated dirs, files, symlinks, or package source without --force, and honors --dir & --copy", () => {
    const home = makeTempDir("rh100x-safe-home-")
    const cwd = makeTempDir("rh100x-safe-cwd-")
    const unrelated = makeTempDir("rh100x-unrelated-")
    const customDir = makeTempDir("rh100x-custom-dir-")
    try {
      mkdirSync(join(cwd, ".claude", "skills"), { recursive: true })
      writeFileSync(join(unrelated, "readme.txt"), "keep me", "utf8")

      // 1. Refuse installing over PACKAGE_ROOT/skills
      assert.throws(
        () => runInstall(parseArgs(["--no-deps", "--dir", join(PACKAGE_ROOT, "skills")]), { home, cwd, log: () => {} }),
        (err) => err.exitCode === 2 && /package source directory/.test(err.message)
      )

      // 2. Refuse unrelated symlinks in BOTH canonical and secondary dirs without --force (atomically)
      const secConflict = join(cwd, ".claude", "skills", "remove-half-then-100x")
      const canonicalDir = join(cwd, ".agents", "skills")
      if (process.platform !== "win32") {
        symlinkSync(unrelated, secConflict, "dir")
        assert.throws(
          () => runInstall(parseArgs(["--project", "--no-deps"]), { home, cwd, log: () => {} }),
          /Refusing to overwrite unrelated symlink/
        )
        assert.equal(existsSync(canonicalDir), false)
        rmSync(secConflict, { force: true })

        mkdirSync(canonicalDir, { recursive: true })
        const canonicalLinkConflict = join(canonicalDir, "remove-half-then-100x")
        symlinkSync(unrelated, canonicalLinkConflict, "dir")
        assert.throws(
          () => runInstall(parseArgs(["--project", "--no-deps"]), { home, cwd, log: () => {} }),
          /Refusing to overwrite unrelated symlink/
        )
        rmSync(canonicalLinkConflict, { force: true })
      } else {
        mkdirSync(canonicalDir, { recursive: true })
      }

      // 3. Refuse unrelated file in canonical dir without --force
      writeFileSync(join(canonicalDir, "remove-half-then-100x"), "not a skill", "utf8")
      assert.throws(
        () => runInstall(parseArgs(["--project", "--no-deps"]), { home, cwd, log: () => {} }),
        /Refusing to overwrite existing file/
      )

      // 4. --force + --copy + --dir succeeds cleanly and preserves case studies appended in copied agent dir
      const forced = runInstall(parseArgs(["--project", "--copy", "--no-deps", "--force", "--dir", customDir]), {
        home,
        cwd,
        log: () => {},
      })
      assert.equal(forced.ok, true)
      const claudeCopied = join(cwd, ".claude", "skills", "remove-half-then-100x")
      for (const dst of [claudeCopied, join(customDir, "remove-half-then-100x")]) {
        assert.equal(lstatSync(dst).isDirectory(), true)
        assert.equal(lstatSync(dst).isSymbolicLink(), false)
        assert.match(readFileSync(join(dst, "SKILL.md"), "utf8"), /name:\s*remove-half-then-100x/)
      }
      const copiedStudy = join(claudeCopied, "references", "case-studies", "2027-02-01-win-app.md")
      writeFileSync(copiedStudy, "# Case Study: win-app\n", "utf8")
      const rerunCopy = runInstall(parseArgs(["--project", "--copy", "--no-deps"]), { home, cwd, log: () => {} })
      assert.equal(rerunCopy.ok, true)
      assert.equal(existsSync(copiedStudy), true)
    } finally {
      rmSync(home, { recursive: true, force: true })
      rmSync(cwd, { recursive: true, force: true })
      rmSync(unrelated, { recursive: true, force: true })
      rmSync(customDir, { recursive: true, force: true })
    }
  })

  it("builds valid skills add flags (no -p for project, -g for global, -a universal for --agent none), links companions, and surfaces failures", () => {
    const home = makeTempDir("rh100x-comp-home-")
    const cwd = makeTempDir("rh100x-comp-cwd-")
    try {
      mkdirSync(join(home, ".claude"), { recursive: true })

      // Verify exact CLI flag contracts
      const projCmds = buildCompanionCommands(parseArgs(["--project", "--agent", "claude"]), ["claude"])
      assert.equal(projCmds.length, 2)
      assert.equal(projCmds[0].args.includes("-p"), false)
      assert.equal(projCmds[0].args.includes("-g"), false)
      assert.ok(projCmds[0].args.includes("-a"))
      assert.ok(projCmds[0].args.includes("claude-code"))

      const globalCmds = buildCompanionCommands(parseArgs(["--global"]), [])
      assert.equal(globalCmds[0].args.includes("-g"), true)
      assert.equal(globalCmds[0].args.includes("-p"), false)

      const noneCmds = buildCompanionCommands(parseArgs(["--agent", "none"]), [])
      assert.ok(noneCmds[0].args.includes("-a"))
      assert.ok(noneCmds[0].args.includes("universal"))

      // Verify --no-ui skips impeccable and links installed companions into detected agent dirs
      const invoked = []
      const okRes = runInstall(parseArgs(["--no-ui"]), {
        home,
        cwd,
        log: () => {},
        execCompanion: (cmd) => {
          invoked.push(cmd)
          for (const s of cmd.skills) {
            const dst = join(home, ".agents", "skills", s)
            mkdirSync(dst, { recursive: true })
            writeFileSync(join(dst, "SKILL.md"), `---\nname: ${s}\n---\n`)
          }
          return { ok: true, status: 0, error: null }
        },
      })
      assert.equal(okRes.ok, true)
      assert.equal(invoked.length, 1)
      assert.equal(invoked[0].repo, "mattpocock/skills")
      assert.deepEqual(invoked[0].skills, ["codebase-design", "domain-modeling"])
      assert.equal(existsSync(join(home, ".claude", "skills", "codebase-design", "SKILL.md")), true)
      assert.equal(existsSync(join(home, ".claude", "skills", "domain-modeling", "SKILL.md")), true)

      // Verify companion failures surface error details and return exitCode 1
      const errs = []
      const failRes = runInstall(parseArgs([]), {
        home,
        cwd,
        log: () => {},
        errorLog: (m) => errs.push(m),
        execCompanion: () => ({ ok: false, status: 1, error: "offline" }),
      })
      assert.equal(failRes.ok, false)
      assert.equal(failRes.exitCode, 1)
      assert.equal(failRes.failedCompanions.length, 2)
      assert.ok(errs.some((l) => l.includes("mattpocock/skills") && l.includes("offline")))
    } finally {
      rmSync(home, { recursive: true, force: true })
      rmSync(cwd, { recursive: true, force: true })
    }
  })

  it("runs cleanly as a hermetic CLI subprocess for --help, --check (--no-deps), and invalid-flag exit code 2", () => {
    const home = makeTempDir("rh100x-cli-home-")
    try {
      const env = { ...process.env, HOME: home, USERPROFILE: home }
      const helpOut = execFileSync(process.execPath, [join(PACKAGE_ROOT, "bin", "install.mjs"), "--help"], {
        encoding: "utf8",
        env,
      })
      assert.match(helpOut, /npx github:yangsi7\/remove-half-then-100x/)
      assert.match(helpOut, /--no-ui/)

      const checkOut = execFileSync(
        process.execPath,
        [join(PACKAGE_ROOT, "bin", "install.mjs"), "--check", "--no-deps"],
        { encoding: "utf8", env }
      )
      assert.match(checkOut, /remove-half-then-100x/)
      assert.doesNotMatch(checkOut, /codebase-design/)

      const bad = spawnSync(process.execPath, [join(PACKAGE_ROOT, "bin", "install.mjs"), "--not-a-flag"], {
        encoding: "utf8",
        env,
      })
      assert.equal(bad.status, 2)
      assert.match(bad.stderr, /Unknown option/)
    } finally {
      rmSync(home, { recursive: true, force: true })
    }
  })
})

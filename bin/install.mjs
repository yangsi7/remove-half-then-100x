#!/usr/bin/env node
/**
 * Zero-dependency installer for remove-half-then-100x and its companion skills.
 *
 * Usage:
 *   npx github:yangsi7/remove-half-then-100x [options]
 *   node bin/install.mjs [options]
 *
 * Installs:
 *   1. Bundled skills (copied safely out of npx cache into canonical .agents/skills/,
 *      preserving any user-appended case studies on upgrade):
 *      - remove-half-then-100x (MIT)
 *      - test-audit (adapted from OpenClaw, MIT)
 *   2. Upstream companion skills (via `npx --yes skills add ...`, unless --no-deps):
 *      - codebase-design & domain-modeling from mattpocock/skills (MIT)
 *      - impeccable from pbakaus/impeccable (Apache-2.0, skip with --no-ui)
 *   3. Links/copies bundled and companion skills into detected coding-agent skill
 *      directories and checks which optional static-analysis CLIs are available.
 */

import { spawnSync } from "node:child_process"
import {
  chmodSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs"
import { homedir } from "node:os"
import { basename, dirname, join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { detectTools } from "../skills/remove-half-then-100x/scripts/measure-codebase.mjs"

const __dirname = dirname(fileURLToPath(import.meta.url))
export const PACKAGE_ROOT = resolve(__dirname, "..")
export const BUNDLED_SKILLS = ["remove-half-then-100x", "test-audit"]

export const AGENT_SKILL_DIRS = {
  claude: { global: [".claude", "skills"], project: [".claude", "skills"], skillsCliName: "claude-code" },
  codex: { global: [".codex", "skills"], project: [".codex", "skills"], skillsCliName: "codex" },
  cursor: { global: [".cursor", "skills"], project: [".cursor", "skills"], skillsCliName: "cursor" },
  opencode: { global: [".config", "opencode", "skills"], project: [".opencode", "skills"], skillsCliName: "opencode" },
  gemini: { global: [".gemini", "skills"], project: [".gemini", "skills"], skillsCliName: "gemini-cli" },
  windsurf: { global: [".codeium", "windsurf", "skills"], project: [".windsurf", "skills"], skillsCliName: "windsurf" },
}

export const EXTERNAL_COMPANIONS = [
  {
    id: "mattpocock",
    repo: "mattpocock/skills",
    skills: ["codebase-design", "domain-modeling"],
    license: "MIT",
    uiOnly: false,
  },
  {
    id: "impeccable",
    repo: "pbakaus/impeccable",
    skills: ["impeccable"],
    license: "Apache-2.0",
    uiOnly: true,
  },
]

export function parseArgs(argv) {
  const opts = {
    scope: "global",
    agents: null, // null = auto-detect existing agent dirs
    extraDirs: [],
    copy: process.platform === "win32",
    deps: true,
    ui: true,
    force: false,
    dryRun: false,
    check: false,
    help: false,
  }

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === "-h" || arg === "--help") opts.help = true
    else if (arg === "-g" || arg === "--global") opts.scope = "global"
    else if (arg === "-p" || arg === "--project") opts.scope = "project"
    else if (arg === "--copy") opts.copy = true
    else if (arg === "--no-deps") opts.deps = false
    else if (arg === "--no-ui") opts.ui = false
    else if (arg === "--force") opts.force = true
    else if (arg === "--dry-run") opts.dryRun = true
    else if (arg === "--check") opts.check = true
    else if (arg === "-a" || arg === "--agent" || arg.startsWith("--agent=")) {
      const val = arg.includes("=") ? arg.split("=").slice(1).join("=") : argv[++i]
      if (!val || val.startsWith("-")) {
        throw Object.assign(new Error("Missing value for --agent"), { exitCode: 2 })
      }
      const list = val.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean)
      if (list.length === 0) {
        throw Object.assign(new Error("Missing value for --agent"), { exitCode: 2 })
      }
      const validTokens = new Set([...Object.keys(AGENT_SKILL_DIRS), "all", "none"])
      for (const token of list) {
        if (!validTokens.has(token)) {
          throw Object.assign(
            new Error(`Unknown agent "${token}". Valid: ${Object.keys(AGENT_SKILL_DIRS).join(", ")}, all, none`),
            { exitCode: 2 }
          )
        }
      }
      if (list.includes("none")) {
        if (list.length > 1) {
          throw Object.assign(new Error('--agent "none" cannot be combined with other agent names'), { exitCode: 2 })
        }
        opts.agents = []
      } else if (list.includes("all")) {
        opts.agents = Object.keys(AGENT_SKILL_DIRS)
      } else {
        opts.agents = [...new Set([...(opts.agents ?? []), ...list])]
      }
    } else if (arg === "--dir" || arg.startsWith("--dir=")) {
      const val = arg.includes("=") ? arg.split("=").slice(1).join("=") : argv[++i]
      if (!val || val.startsWith("-")) {
        throw Object.assign(new Error("Missing value for --dir"), { exitCode: 2 })
      }
      opts.extraDirs.push(resolve(val))
    } else {
      throw Object.assign(new Error(`Unknown option: ${arg}`), { exitCode: 2 })
    }
  }
  return opts
}

export function usageText() {
  return [
    "remove-half-then-100x — living agent skill & companion installer",
    "",
    "Usage:",
    "  npx github:yangsi7/remove-half-then-100x [options]",
    "",
    "Options:",
    "  -g, --global            Install globally to ~/.agents/skills + detected agent dirs (default)",
    "  -p, --project           Install into current project (.agents/skills + detected agent dirs)",
    "  -a, --agent <list>      Target agent dirs (claude,codex,cursor,opencode,gemini,windsurf,all,none)",
    "      --dir <path>        Also install/link into a custom skills directory (repeatable)",
    "      --copy              Copy into agent directories instead of symlinking (default on Windows)",
    "      --no-deps           Install bundled skills only (skip mattpocock/skills & impeccable)",
    "      --no-ui             Skip optional UI companion skill (pbakaus/impeccable)",
    "      --force             Overwrite unrelated files/folders at target skill paths",
    "      --dry-run           Print planned actions without writing files or pulling network deps",
    "      --check             Report installed skills and available analysis CLIs without editing",
    "  -h, --help              Show this help",
  ].join("\n")
}

function readSkillName(skillDir) {
  const skillMd = join(skillDir, "SKILL.md")
  if (!existsSync(skillMd)) return null
  try {
    const head = readFileSync(skillMd, "utf8").slice(0, 600)
    const m = head.match(/^name:\s*["']?([^\s"'#]+)["']?/m)
    return m ? m[1] : null
  } catch {
    return null
  }
}

function safeLstat(p) {
  try {
    return lstatSync(p)
  } catch {
    return null
  }
}

function safeRealpath(p) {
  try {
    return realpathSync(p)
  } catch {
    return resolve(p)
  }
}

function isSameLocation(a, b) {
  if (resolve(a) === resolve(b)) return true
  if (existsSync(a) && existsSync(b)) {
    return safeRealpath(a) === safeRealpath(b)
  }
  return false
}

export function resolveTargetDirs({ scope, agents, extraDirs }, { home = homedir(), cwd = process.cwd() } = {}) {
  const baseRoot = scope === "project" ? cwd : home
  const canonicalSkillsDir = join(baseRoot, ".agents", "skills")

  let selectedAgents
  if (agents !== null) {
    selectedAgents = agents
  } else {
    selectedAgents = Object.entries(AGENT_SKILL_DIRS)
      .filter(([, cfg]) => {
        const parts = scope === "project" ? cfg.project : cfg.global
        return existsSync(join(baseRoot, ...parts.slice(0, -1)))
      })
      .map(([name]) => name)
  }

  const secondaryDirs = []
  const seen = new Set([resolve(canonicalSkillsDir)])
  for (const agent of selectedAgents) {
    const parts = scope === "project" ? AGENT_SKILL_DIRS[agent].project : AGENT_SKILL_DIRS[agent].global
    const dir = resolve(join(baseRoot, ...parts))
    if (!seen.has(dir)) {
      seen.add(dir)
      secondaryDirs.push({ label: agent, dir })
    }
  }
  for (const rawDir of extraDirs) {
    const dir = resolve(rawDir)
    if (!seen.has(dir)) {
      seen.add(dir)
      secondaryDirs.push({ label: "custom", dir })
    }
  }

  return { canonicalSkillsDir, selectedAgents, secondaryDirs }
}

function canReplacePath(targetPath, expectedSkillName, force, canonicalDst = null) {
  const st = safeLstat(targetPath)
  if (!st) return { ok: true, state: "new" }
  if (st.isSymbolicLink()) {
    if (force) return { ok: true, state: "force-overwrite" }
    // Broken symlink, link to our canonical skill dir, or link to a matching skill may be updated safely
    if (!existsSync(targetPath)) return { ok: true, state: "broken-symlink" }
    if (canonicalDst && resolve(targetPath) !== resolve(canonicalDst)) {
      try {
        const linked = resolve(safeRealpath(dirname(targetPath)), readlinkSync(targetPath))
        if (isSameLocation(linked, canonicalDst)) return { ok: true, state: "symlink" }
      } catch {
        // inspect skill name below
      }
    }
    if (readSkillName(targetPath) === expectedSkillName) return { ok: true, state: "symlink" }
    return {
      ok: false,
      reason: `Refusing to overwrite unrelated symlink ${targetPath} (pass --force to override)`,
    }
  }
  if (st.isDirectory()) {
    const existingName = readSkillName(targetPath)
    if (existingName === expectedSkillName || force) {
      return { ok: true, state: existingName === expectedSkillName ? "update" : "force-overwrite" }
    }
    return {
      ok: false,
      reason: `Refusing to overwrite unrelated directory ${targetPath} (pass --force to override)`,
    }
  }
  if (force) return { ok: true, state: "force-overwrite" }
  return {
    ok: false,
    reason: `Refusing to overwrite existing file ${targetPath} (pass --force to override)`,
  }
}

function extractCaseStudyRowFile(line) {
  const m = line.match(/^\|\s*\[`?([^`\]]+)`?\]\(([^)]+)\)\s*\|/)
  return m ? m[2].trim() : null
}

function snapshotUserCaseStudies(srcDir, dstDir) {
  const srcCasesDir = join(srcDir, "references", "case-studies")
  const dstCasesDir = join(dstDir, "references", "case-studies")
  if (!existsSync(srcCasesDir) || !existsSync(dstCasesDir)) {
    return { files: [], extraIndexRows: [] }
  }

  const bundledNames = new Set(readdirSync(srcCasesDir))
  const files = []
  for (const name of readdirSync(dstCasesDir)) {
    if (name === ".DS_Store" || bundledNames.has(name)) continue
    const full = join(dstCasesDir, name)
    const st = safeLstat(full)
    if (!st || !st.isFile()) continue
    files.push({ name, content: readFileSync(full) })
  }

  const extraIndexRows = []
  const srcIndexPath = join(srcCasesDir, "index.md")
  const dstIndexPath = join(dstCasesDir, "index.md")
  if (existsSync(srcIndexPath) && existsSync(dstIndexPath)) {
    const srcLines = readFileSync(srcIndexPath, "utf8").split(/\r?\n/)
    const bundledLinks = new Set(srcLines.map(extractCaseStudyRowFile).filter(Boolean))
    const dstLines = readFileSync(dstIndexPath, "utf8").split(/\r?\n/)
    for (const line of dstLines) {
      const link = extractCaseStudyRowFile(line)
      if (link && !bundledLinks.has(link)) extraIndexRows.push(line)
    }
  }

  return { files, extraIndexRows }
}

function restoreUserCaseStudies(dstDir, preserved) {
  if (!preserved || (preserved.files.length === 0 && preserved.extraIndexRows.length === 0)) {
    return []
  }
  const dstCasesDir = join(dstDir, "references", "case-studies")
  mkdirSync(dstCasesDir, { recursive: true })
  const restoredNames = []
  for (const f of preserved.files) {
    writeFileSync(join(dstCasesDir, f.name), f.content)
    restoredNames.push(f.name)
  }

  const indexPath = join(dstCasesDir, "index.md")
  if (preserved.extraIndexRows.length > 0 && existsSync(indexPath)) {
    const lines = readFileSync(indexPath, "utf8").split(/\r?\n/)
    let lastTableIdx = -1
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].trimStart().startsWith("|")) lastTableIdx = i
    }
    if (lastTableIdx >= 0) {
      lines.splice(lastTableIdx + 1, 0, ...preserved.extraIndexRows)
    } else {
      lines.push(...preserved.extraIndexRows)
    }
    writeFileSync(indexPath, lines.join("\n"), "utf8")
  }
  return restoredNames
}

function copySkillDir(srcDir, dstDir, { preserveCaseStudies = false } = {}) {
  const preserved = preserveCaseStudies ? snapshotUserCaseStudies(srcDir, dstDir) : null
  rmSync(dstDir, { recursive: true, force: true })
  mkdirSync(dirname(dstDir), { recursive: true })
  cpSync(srcDir, dstDir, {
    recursive: true,
    filter: (src) => basename(src) !== ".DS_Store",
  })
  const scriptPath = join(dstDir, "scripts", "measure-codebase.mjs")
  if (process.platform !== "win32" && existsSync(scriptPath)) {
    chmodSync(scriptPath, 0o755)
  }
  return preserveCaseStudies ? restoreUserCaseStudies(dstDir, preserved) : []
}

function linkOrCopySkill(canonicalSkillPath, targetSkillPath, copyMode) {
  const preserveCaseStudies = basename(canonicalSkillPath) === "remove-half-then-100x"
  if (copyMode) {
    copySkillDir(canonicalSkillPath, targetSkillPath, { preserveCaseStudies })
    return "copied"
  }
  const st = safeLstat(targetSkillPath)
  if (st?.isSymbolicLink()) {
    try {
      const resolvedExisting = resolve(safeRealpath(dirname(targetSkillPath)), readlinkSync(targetSkillPath))
      if (isSameLocation(resolvedExisting, canonicalSkillPath)) return "linked (unchanged)"
    } catch {
      // fall through and relink
    }
  }
  rmSync(targetSkillPath, { recursive: true, force: true })
  mkdirSync(dirname(targetSkillPath), { recursive: true })
  // Resolve realpaths so symlinked dotfile dirs (e.g. ~/.claude -> ~/dotfiles/claude) get valid relative links
  const realParent = safeRealpath(dirname(targetSkillPath))
  const realCanonical = safeRealpath(canonicalSkillPath)
  const relTarget = relative(realParent, realCanonical)
  try {
    symlinkSync(relTarget, targetSkillPath, "dir")
    return "linked"
  } catch {
    copySkillDir(canonicalSkillPath, targetSkillPath, { preserveCaseStudies })
    return "copied (symlink fallback)"
  }
}

export function buildCompanionCommands(opts, selectedAgents) {
  if (!opts.deps) return []
  const npxBin = process.platform === "win32" ? "npx.cmd" : "npx"
  const commands = []

  for (const comp of EXTERNAL_COMPANIONS) {
    if (comp.uiOnly && !opts.ui) continue
    const args = ["--yes", "skills", "add", comp.repo]
    for (const s of comp.skills) args.push("--skill", s)
    // Project scope is the default in Vercel's `skills add`; pass -g only for global scope
    if (opts.scope === "global") args.push("-g")
    args.push("-y")
    if (opts.copy) args.push("--copy")
    if (opts.agents !== null) {
      if (selectedAgents.length === 0) {
        // --agent none: target universal (.agents/skills) only so other agent dirs stay untouched
        args.push("-a", "universal")
      } else {
        for (const a of selectedAgents) {
          const mapped = AGENT_SKILL_DIRS[a]?.skillsCliName
          if (mapped) args.push("-a", mapped)
        }
      }
    }
    commands.push({
      ...comp,
      bin: npxBin,
      args,
      display: `${npxBin} ${args.join(" ")}`,
    })
  }
  return commands
}

function defaultExecCompanion(cmd, cwd) {
  const res = spawnSync(cmd.bin, cmd.args, {
    cwd,
    stdio: "inherit",
    shell: process.platform === "win32",
  })
  return { ok: res.status === 0, status: res.status ?? 1, error: res.error?.message ?? null }
}

export function runCheck(opts, { home = homedir(), cwd = process.cwd(), log = console.log } = {}) {
  const { canonicalSkillsDir, secondaryDirs } = resolveTargetDirs(opts, { home, cwd })
  const tools = detectTools(cwd)
  const expectedSkills = [
    ...BUNDLED_SKILLS,
    ...(opts.deps ? ["codebase-design", "domain-modeling", ...(opts.ui ? ["impeccable"] : [])] : []),
  ]

  const skillStatus = {}
  for (const skill of expectedSkills) {
    const locations = [canonicalSkillsDir, ...secondaryDirs.map((d) => d.dir)]
    const foundAt = locations.find((dir) => existsSync(join(dir, skill, "SKILL.md")))
    skillStatus[skill] = foundAt ? join(foundAt, skill) : null
  }

  log(`Scope: ${opts.scope} (${canonicalSkillsDir})`)
  log("\nSkills:")
  for (const [skill, found] of Object.entries(skillStatus)) {
    log(`  ${found ? "[ok]" : "[missing]"} ${skill}${found ? ` -> ${found}` : ""}`)
  }
  log("\nAnalysis & test CLIs (optional helpers for Phase 0-5):")
  for (const [tool, present] of Object.entries(tools)) {
    log(`  ${present ? "[ok]" : "[missing]"} ${tool}`)
  }
  return { ok: true, skillStatus, tools }
}

export function runInstall(
  opts,
  {
    packageRoot = PACKAGE_ROOT,
    home = homedir(),
    cwd = process.cwd(),
    execCompanion = defaultExecCompanion,
    log = console.log,
    errorLog = console.error,
  } = {}
) {
  if (opts.help) {
    log(usageText())
    return { ok: true, actions: [] }
  }
  if (opts.check) {
    return runCheck(opts, { home, cwd, log })
  }

  const { canonicalSkillsDir, selectedAgents, secondaryDirs } = resolveTargetDirs(opts, { home, cwd })
  const actions = []
  const prefix = opts.dryRun ? "[dry-run] " : ""

  // 1. Validate all target paths before modifying anything
  for (const skill of BUNDLED_SKILLS) {
    const srcDir = join(packageRoot, "skills", skill)
    if (!existsSync(join(srcDir, "SKILL.md"))) {
      throw Object.assign(new Error(`Bundled skill missing in package: ${srcDir}`), { exitCode: 1 })
    }
    const canonicalDst = join(canonicalSkillsDir, skill)
    if (isSameLocation(srcDir, canonicalDst)) {
      throw Object.assign(
        new Error(`Refusing to overwrite package source directory ${srcDir}`),
        { exitCode: 2 }
      )
    }
    const checkCanonical = canReplacePath(canonicalDst, skill, opts.force, null)
    if (!checkCanonical.ok) {
      throw Object.assign(new Error(checkCanonical.reason), { exitCode: 1 })
    }
    for (const sec of secondaryDirs) {
      const secDst = join(sec.dir, skill)
      if (isSameLocation(srcDir, secDst)) {
        throw Object.assign(
          new Error(`Refusing to overwrite package source directory ${srcDir}`),
          { exitCode: 2 }
        )
      }
      const checkSec = canReplacePath(secDst, skill, opts.force, canonicalDst)
      if (!checkSec.ok) {
        throw Object.assign(new Error(checkSec.reason), { exitCode: 1 })
      }
    }
  }

  // 2. Copy bundled skills into canonical .agents/skills/ and link/copy into detected agent dirs
  log(`${prefix}Installing bundled skills (${BUNDLED_SKILLS.join(", ")}) [${opts.scope}]`)
  for (const skill of BUNDLED_SKILLS) {
    const srcDir = join(packageRoot, "skills", skill)
    const canonicalDst = join(canonicalSkillsDir, skill)
    const preserveCaseStudies = skill === "remove-half-then-100x"
    const preservedFiles = opts.dryRun ? [] : copySkillDir(srcDir, canonicalDst, { preserveCaseStudies })
    actions.push({ kind: "copy", skill, to: canonicalDst, preservedFiles })
    log(`  ${prefix}copied ${skill} -> ${canonicalDst}`)
    if (preservedFiles.length > 0) {
      log(`    preserved ${preservedFiles.length} local case study file(s): ${preservedFiles.join(", ")}`)
    }

    for (const sec of secondaryDirs) {
      const secDst = join(sec.dir, skill)
      const mode = opts.dryRun ? (opts.copy ? "copy" : "link") : linkOrCopySkill(canonicalDst, secDst, opts.copy)
      actions.push({ kind: mode, skill, agent: sec.label, to: secDst })
      log(`  ${prefix}${mode} ${skill} (${sec.label}) -> ${secDst}`)
    }
  }

  // 3. Install upstream companion skills via `npx skills add`
  const companionCmds = buildCompanionCommands(opts, selectedAgents)
  const failedCompanions = []
  if (companionCmds.length === 0) {
    log(`\n${prefix}Skipping external companion skills (--no-deps).`)
  } else {
    log(`\n${prefix}Installing upstream companion skills via skills CLI:`)
    for (const cmd of companionCmds) {
      log(`  ${prefix}${cmd.skills.join(", ")} (${cmd.repo}, ${cmd.license})`)
      log(`    $ ${cmd.display}`)
      actions.push({ kind: "companion", repo: cmd.repo, skills: cmd.skills, command: cmd.display })
      if (!opts.dryRun) {
        const res = execCompanion(cmd, cwd)
        if (!res.ok) {
          failedCompanions.push({ cmd, status: res.status, error: res.error })
          const detail = res.error ? `: ${res.error}` : ""
          errorLog(`  [warn] Failed to install ${cmd.skills.join(", ")} from ${cmd.repo} (exit ${res.status}${detail})`)
        } else {
          // Ensure companions installed into canonical .agents/skills/ are also reachable from all target agent/custom dirs
          for (const skill of cmd.skills) {
            const canonicalCompanion = join(canonicalSkillsDir, skill)
            if (!existsSync(join(canonicalCompanion, "SKILL.md"))) continue
            for (const sec of secondaryDirs) {
              const secDst = join(sec.dir, skill)
              if (existsSync(join(secDst, "SKILL.md"))) continue
              const checkSec = canReplacePath(secDst, skill, opts.force, canonicalCompanion)
              if (!checkSec.ok) continue
              const mode = linkOrCopySkill(canonicalCompanion, secDst, opts.copy)
              actions.push({ kind: mode, skill, agent: sec.label, to: secDst })
              log(`  ${mode} ${skill} (${sec.label}) -> ${secDst}`)
            }
          }
        }
      }
    }
  }

  // 4. Report optional static-analysis CLI health
  const tools = detectTools(cwd)
  const presentTools = Object.entries(tools).filter(([, ok]) => ok).map(([k]) => k)
  const missingCore = ["scc", "knip", "jscpd", "depcruise"].filter((k) => !tools[k])

  log("\nOptional analysis CLIs:")
  log(`  Detected: ${presentTools.length ? presentTools.join(", ") : "none"}`)
  if (missingCore.length > 0) {
    log(`  Recommended for JS/TS runs (missing): ${missingCore.join(", ")}`)
    log("    macOS/Linux: brew install scc   |   JS/TS devDeps: npm i -D knip jscpd dependency-cruiser")
  }

  if (failedCompanions.length > 0) {
    errorLog("\nBundled skills installed, but one or more upstream companion installs failed.")
    errorLog("Re-run manually once network access is available:")
    for (const f of failedCompanions) errorLog(`  ${f.cmd.display}`)
    return { ok: false, exitCode: 1, actions, failedCompanions, tools }
  }

  log(`\n${prefix}Done! Invoke /remove-half-then-100x inside any target git repository to start Phase 0.`)
  return { ok: true, exitCode: 0, actions, failedCompanions: [], tools }
}

function isMainModule() {
  if (!process.argv[1]) return false
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(resolve(process.argv[1]))
  } catch {
    return false
  }
}

if (isMainModule()) {
  try {
    const opts = parseArgs(process.argv.slice(2))
    const result = runInstall(opts)
    process.exit(result.exitCode ?? 0)
  } catch (err) {
    console.error(`remove-half-then-100x: ${err.message}`)
    process.exit(err.exitCode ?? 1)
  }
}

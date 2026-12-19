#!/usr/bin/env node
/**
 * Stack-agnostic baseline & diff measurement script for remove-half-then-100x.
 *
 * Usage:
 *   node measure-codebase.mjs [--repo <dir>] [--base <commit>] [--out <json-path>] [--support-pattern <regex>]
 *   node measure-codebase.mjs --compare <before.json> <after.json>
 *   node measure-codebase.mjs --help
 *
 * Measures:
 *   - Tracked code lines split into implementation, tests, test support, and tooling via `git ls-files -z`
 *   - Tracked implementation breakdown by file extension (`trackedCode.byExtension`)
 *   - Separated `git diff --numstat --no-renames -z <base>..HEAD` (prod vs test vs support vs tooling)
 *   - Installed static-analysis & test CLIs (project-local node_modules/.bin, .venv/bin, venv/bin, and PATH)
 *   - Production LOC & cyclomatic complexity via `scc --by-file` scoped strictly to tracked impl files
 */

import { execFileSync } from "node:child_process"
import {
  accessSync,
  constants,
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  statSync,
  writeFileSync,
} from "node:fs"
import { delimiter, dirname, extname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

export const CODE_EXTS = new Set([
  ".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs",
  ".py", ".go", ".rs", ".rb", ".java", ".kt", ".swift", ".cs",
  ".cpp", ".cc", ".c", ".h", ".hpp", ".php", ".ex", ".exs", ".vue", ".svelte",
])

export const DETECTED_TOOLS = [
  "scc", "knip", "jscpd", "depcruise",
  "vitest", "jest", "pytest", "go", "cargo",
  "ruff", "vulture", "golangci-lint", "ffmpeg",
]

const SUPPORT_PATH_RE =
  /(?:^|\/)(?:tests?\/(?:helpers|fixtures|mocks|fakes|stubs|support|factories|harness)|__mocks__|__fixtures__|testutil|testdata)(?:\/|$)/i
const TEST_DIR_RE = /(?:^|\/)(?:__tests__|tests?|specs?)\//i
const TEST_NAME_RE = /(?:\.(?:test|spec)|_test|_spec)\.[^.]+$|(?:^|\/)test_[^/]+\.py$/i
const TEST_CLASS_NAME_RE = /(?:Test|Tests|Spec)\.(?:java|kt|swift|cs|php)$/
const FIXTURE_DATA_RE =
  /(?:^|\/)(?:tests?\/fixtures\/|__snapshots__\/|fixtures\/|testdata\/).*\.(?:json|txt|html|csv|xml|snap|ya?ml|sql)$/i
const TOOLING_DIR_RE =
  /^(?:scripts|docs)\/|(?:^|\/)\.(?:claude|agents|github|vscode|cursor)\//i
const TOOLING_FILE_RE =
  /(?:^|\/)(?:package\.json|pnpm-lock\.yaml|package-lock\.json|yarn\.lock|tsconfig.*\.json|vitest.*\.[^/]+|jest\.config\.[^/]+|eslint\.config\.[^/]+|biome\.jsonc?|postcss\.config\.[^/]+|next\.config\.[^/]+|tailwind\.config\.[^/]+|vite\.config\.[^/]+|pyproject\.toml|Cargo\.toml|Cargo\.lock|go\.mod|go\.sum|Makefile|Dockerfile)$/i
const DOC_OR_CONFIG_EXT_RE =
  /\.(?:md|mdx|txt|json|jsonc|ya?ml|toml|lock|ini|cfg|env|example|gitignore|prettierrc|npmrc|svg|png|jpe?g|gif|webp|ico|woff2?|ttf|otf|pdf)$/i

function run(cmd, args, cwd) {
  try {
    return execFileSync(cmd, args, {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      maxBuffer: 100 * 1024 * 1024,
    })
  } catch {
    return null
  }
}

function isTestFilePath(normalized) {
  return (
    TEST_DIR_RE.test(normalized) ||
    TEST_NAME_RE.test(normalized) ||
    TEST_CLASS_NAME_RE.test(normalized)
  )
}

export function classifyFile(file, extraSupportRes = []) {
  const normalized = file.replace(/\\/g, "/")
  const ext = extname(normalized).toLowerCase()
  if (
    SUPPORT_PATH_RE.test(normalized) ||
    FIXTURE_DATA_RE.test(normalized) ||
    extraSupportRes.some((re) => re.test(normalized))
  ) {
    return "support"
  }
  if (TOOLING_DIR_RE.test(normalized) || TOOLING_FILE_RE.test(normalized)) {
    if (isTestFilePath(normalized)) return CODE_EXTS.has(ext) ? "test" : "support"
    return "tooling"
  }
  if (isTestFilePath(normalized)) {
    return CODE_EXTS.has(ext) ? "test" : "support"
  }
  if (!CODE_EXTS.has(ext) && DOC_OR_CONFIG_EXT_RE.test(normalized)) {
    return "tooling"
  }
  return CODE_EXTS.has(ext) ? "prod" : "tooling"
}

function countLines(fullPath) {
  if (!existsSync(fullPath)) return 0
  let st
  try {
    st = statSync(fullPath)
  } catch {
    return 0
  }
  if (!st.isFile()) return 0
  const buf = readFileSync(fullPath)
  if (buf.length === 0) return 0
  let lines = 0
  for (let i = 0; i < buf.length; i++) if (buf[i] === 10) lines++
  if (buf[buf.length - 1] !== 10) lines++
  return lines
}

function isExecutable(filePath) {
  try {
    const st = statSync(filePath)
    if (!st.isFile()) return false
    accessSync(filePath, process.platform === "win32" ? constants.F_OK : constants.X_OK)
    return true
  } catch {
    return false
  }
}

export function resolveBinary(bin, cwd = process.cwd()) {
  const exts = process.platform === "win32" ? [".cmd", ".exe", ".bat", ""] : [""]
  const venvBin = process.platform === "win32" ? "Scripts" : "bin"
  const localDirs = [
    join(cwd, "node_modules", ".bin"),
    join(cwd, ".venv", venvBin),
    join(cwd, "venv", venvBin),
  ]
  const pathDirs = (process.env.PATH || "").split(delimiter).filter(Boolean)
  for (const dir of [...localDirs, ...pathDirs]) {
    for (const ext of exts) {
      const candidate = join(dir, `${bin}${ext}`)
      if (isExecutable(candidate)) return candidate
    }
  }
  return null
}

export function findBinary(bin, cwd = process.cwd()) {
  return resolveBinary(bin, cwd) !== null
}

export function detectTools(cwd) {
  const found = {}
  for (const bin of DETECTED_TOOLS) found[bin] = findBinary(bin, cwd)
  return found
}

function measureScc(cwd, implFiles) {
  const sccPath = resolveBinary("scc", cwd)
  if (!sccPath || implFiles.size === 0) return null
  const raw = run(
    sccPath,
    [
      "--format", "json",
      "--by-file",
      "--exclude-dir", ".git,node_modules,.next,coverage,.remove-half",
      ".",
    ],
    cwd
  )
  if (!raw) return null
  try {
    const langs = JSON.parse(raw)
    let files = 0, lines = 0, code = 0, complexity = 0
    for (const lang of langs) {
      for (const entry of lang.Files || []) {
        const rel = String(entry.Location || "").replace(/^\.\//, "").replace(/\\/g, "/")
        if (!implFiles.has(rel)) continue
        files++
        lines += entry.Lines || 0
        code += entry.Code || 0
        complexity += entry.Complexity || 0
      }
    }
    return { files, lines, code, complexity }
  } catch {
    return null
  }
}

export function measureDiff(cwd, base, extraSupportRes = []) {
  const verified = run("git", ["rev-parse", "--verify", `${base}^{commit}`], cwd)
  if (!verified || !verified.trim()) {
    throw Object.assign(new Error(`Invalid --base commit or ref: ${base}`), { exitCode: 2 })
  }
  const raw = run("git", ["diff", "--numstat", "--no-renames", "-z", `${base}..HEAD`], cwd)
  if (raw === null) {
    throw Object.assign(new Error(`Failed to run git diff for ${base}..HEAD`), { exitCode: 2 })
  }
  const buckets = {
    prod: { files: 0, added: 0, deleted: 0, net: 0 },
    test: { files: 0, added: 0, deleted: 0, net: 0 },
    support: { files: 0, added: 0, deleted: 0, net: 0 },
    tooling: { files: 0, added: 0, deleted: 0, net: 0 },
  }
  for (const record of raw.split("\0").filter(Boolean)) {
    const [aS, dS, file] = record.split("\t")
    if (!file || aS === "-") continue
    const added = Number(aS)
    const deleted = Number(dS)
    const bucket = buckets[classifyFile(file, extraSupportRes)]
    bucket.files++
    bucket.added += added
    bucket.deleted += deleted
    bucket.net += added - deleted
  }
  return buckets
}

export function measureSnapshot(cwd, base = null, extraSupportRes = []) {
  const inside = (run("git", ["rev-parse", "--is-inside-work-tree"], cwd) || "").trim()
  if (inside !== "true") {
    throw Object.assign(new Error(`Not a git repository: ${cwd}`), { exitCode: 2 })
  }
  const commit = (run("git", ["rev-parse", "--short", "HEAD"], cwd) || "").trim()
  if (!commit) {
    throw Object.assign(new Error(`Git repository has no commits yet: ${cwd}`), { exitCode: 2 })
  }
  const branch = (run("git", ["branch", "--show-current"], cwd) || "").trim() || "detached"
  const trackedRaw = run("git", ["ls-files", "-z"], cwd)
  if (trackedRaw === null) {
    throw Object.assign(new Error(`Failed to list tracked files in ${cwd}`), { exitCode: 2 })
  }

  const tracked = trackedRaw.split("\0").filter(Boolean)
  const counts = {
    impl: { files: 0, lines: 0 },
    test: { files: 0, lines: 0 },
    support: { files: 0, lines: 0 },
    tooling: { files: 0, lines: 0 },
  }
  const byExtension = {}
  const implFiles = new Set()

  for (const rawFile of tracked) {
    const file = rawFile.replace(/\\/g, "/")
    const kind = classifyFile(file, extraSupportRes)
    const ext = extname(file).toLowerCase()
    if (kind === "prod" && CODE_EXTS.has(ext)) {
      const n = countLines(resolve(cwd, file))
      counts.impl.files++
      counts.impl.lines += n
      implFiles.add(file)
      if (!byExtension[ext]) byExtension[ext] = { files: 0, lines: 0 }
      byExtension[ext].files++
      byExtension[ext].lines += n
    } else if (kind === "test" && CODE_EXTS.has(ext)) {
      counts.test.files++
      counts.test.lines += countLines(resolve(cwd, file))
    } else if (kind === "support") {
      counts.support.files++
      counts.support.lines += countLines(resolve(cwd, file))
    } else if (kind === "tooling" && CODE_EXTS.has(ext)) {
      counts.tooling.files++
      counts.tooling.lines += countLines(resolve(cwd, file))
    }
  }

  const sortedByExtension = Object.fromEntries(
    Object.entries(byExtension).sort((a, b) => b[1].lines - a[1].lines)
  )

  const totalProdAndTestLines = counts.impl.lines + counts.test.lines + counts.support.lines
  const testSupportLines = counts.test.lines + counts.support.lines
  const testSupportRatioPct =
    totalProdAndTestLines > 0
      ? Math.round((testSupportLines / totalProdAndTestLines) * 10000) / 100
      : 0

  return {
    capturedAt: new Date().toISOString(),
    repo: cwd,
    branch,
    commit,
    trackedCode: {
      ...counts,
      byExtension: sortedByExtension,
      totalProdAndTestLines,
      testSupportLines,
      testSupportRatioPct,
    },
    sccProd: measureScc(cwd, implFiles),
    diffFromBase: base ? { base, buckets: measureDiff(cwd, base, extraSupportRes) } : null,
    tools: detectTools(cwd),
  }
}

function pct(a, b) {
  const diff = b - a
  const sign = diff >= 0 ? "+" : ""
  if (!a) return `${sign}${diff}`
  const d = (diff / a) * 100
  return `${sign}${diff} (${d >= 0 ? "+" : ""}${d.toFixed(1)}%)`
}

export function formatComparison(before, after) {
  const pp = after.trackedCode.testSupportRatioPct - before.trackedCode.testSupportRatioPct
  const ppSign = pp >= 0 ? "+" : ""
  const rows = [
    ["Commit", before.commit, after.commit, "—"],
    [
      "Tracked prod code lines",
      before.trackedCode.impl.lines,
      after.trackedCode.impl.lines,
      pct(before.trackedCode.impl.lines, after.trackedCode.impl.lines),
    ],
    [
      "Tracked test lines",
      before.trackedCode.test.lines,
      after.trackedCode.test.lines,
      pct(before.trackedCode.test.lines, after.trackedCode.test.lines),
    ],
    [
      "Tracked support/fixture lines",
      before.trackedCode.support.lines,
      after.trackedCode.support.lines,
      pct(before.trackedCode.support.lines, after.trackedCode.support.lines),
    ],
    [
      "Test+Support ratio",
      `${before.trackedCode.testSupportRatioPct}%`,
      `${after.trackedCode.testSupportRatioPct}%`,
      `${ppSign}${pp.toFixed(2)} pp`,
    ],
  ]
  if (before.sccProd && after.sccProd) {
    rows.push(
      [
        "Prod code lines (scc)",
        before.sccProd.code,
        after.sccProd.code,
        pct(before.sccProd.code, after.sccProd.code),
      ],
      [
        "Prod complexity (scc)",
        before.sccProd.complexity,
        after.sccProd.complexity,
        pct(before.sccProd.complexity, after.sccProd.complexity),
      ]
    )
  }
  const out = [
    "| Metric | Baseline | Candidate | Delta |",
    "|---|---:|---:|---:|",
    ...rows.map((r) => `| ${r.join(" | ")} |`),
  ]
  if (after.diffFromBase?.buckets) {
    out.push("", `**Separated \`git diff --numstat --no-renames ${after.diffFromBase.base}..HEAD\`:**`)
    for (const [k, v] of Object.entries(after.diffFromBase.buckets)) {
      const sign = v.net >= 0 ? "+" : ""
      out.push(`- ${k}: ${v.files} files | +${v.added} / -${v.deleted} (net ${sign}${v.net})`)
    }
  }
  return out.join("\n")
}

function usage(exitCode = 0) {
  console.log(
    "Usage:\n" +
      "  node measure-codebase.mjs [--repo <dir>] [--base <commit>] [--out <json-path>] [--support-pattern <regex>]\n" +
      "  node measure-codebase.mjs --compare <before.json> <after.json>\n" +
      "\nOptions:\n" +
      "  --repo <dir>              Target git repository (default: cwd)\n" +
      "  --base <commit>           Include separated git diff --numstat --no-renames <base>..HEAD\n" +
      "  --out <json-path>         Write JSON snapshot to file in addition to stdout\n" +
      "  --support-pattern <regex> Classify matching file paths as test support (repeatable, case-insensitive)\n" +
      "  --compare <a> <b>         Format a Markdown before/after comparison table from two JSON snapshots\n" +
      "  -h, --help                Show this help\n"
  )
  process.exit(exitCode)
}

function requireArg(args, i, flag) {
  if (i + 1 >= args.length || args[i + 1].startsWith("--")) {
    console.error(`Missing value for ${flag}`)
    usage(2)
  }
  return args[i + 1]
}

function isMainModule() {
  if (!process.argv[1]) return false
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(resolve(process.argv[1]))
  } catch {
    return false
  }
}

function main() {
  const args = process.argv.slice(2)
  let repo = process.cwd()
  let base = null
  let outPath = null
  let comparePair = null
  const extraSupportRes = []

  for (let i = 0; i < args.length; i++) {
    const flag = args[i]
    if (flag === "--help" || flag === "-h") usage(0)
    else if (flag === "--repo") { repo = resolve(requireArg(args, i, flag)); i++ }
    else if (flag === "--base") { base = requireArg(args, i, flag); i++ }
    else if (flag === "--out") { outPath = resolve(requireArg(args, i, flag)); i++ }
    else if (flag === "--support-pattern") {
      const pattern = requireArg(args, i, flag)
      try {
        extraSupportRes.push(new RegExp(pattern, "i"))
      } catch (err) {
        console.error(`Invalid --support-pattern regex "${pattern}": ${err.message}`)
        process.exit(2)
      }
      i++
    } else if (flag === "--compare") {
      if (i + 2 >= args.length || args[i + 1].startsWith("--") || args[i + 2].startsWith("--")) {
        console.error("--compare requires two JSON snapshot file paths")
        usage(2)
      }
      comparePair = [resolve(args[i + 1]), resolve(args[i + 2])]
      i += 2
    } else {
      console.error(`Unknown argument: ${flag}`)
      usage(2)
    }
  }

  if (comparePair) {
    for (const p of comparePair) {
      if (!existsSync(p)) {
        console.error(`Snapshot file not found: ${p}`)
        process.exit(2)
      }
    }
    try {
      const before = JSON.parse(readFileSync(comparePair[0], "utf8"))
      const after = JSON.parse(readFileSync(comparePair[1], "utf8"))
      console.log(formatComparison(before, after))
      process.exit(0)
    } catch (err) {
      console.error(`Invalid JSON snapshot in --compare: ${err.message}`)
      process.exit(2)
    }
  }

  try {
    const snapshot = measureSnapshot(repo, base, extraSupportRes)
    const json = JSON.stringify(snapshot, null, 2)
    if (outPath) {
      mkdirSync(dirname(outPath), { recursive: true })
      writeFileSync(outPath, `${json}\n`, "utf8")
    }
    console.log(json)
  } catch (err) {
    console.error(err.message)
    process.exit(err.exitCode ?? 1)
  }
}

if (isMainModule()) {
  main()
}

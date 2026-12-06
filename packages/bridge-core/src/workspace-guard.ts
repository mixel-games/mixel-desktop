import { execFile } from "node:child_process";
import { lstat, mkdir, readFile, realpath, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import {
  applyConflictSafeUndo,
  buildMultiFileDiff,
  extractEmbeddedTuning,
  MIXEL_TUNING_MAX_BYTES,
  MIXEL_TUNING_SCRIPT_ID,
  parseMixelTuning,
  type ConflictSafeUndoPlan,
  type FileUnifiedDiff,
} from "@mixel/protocol";

const execFileAsync = promisify(execFile);
const GIT_SHA_RE = /^[a-f0-9]{40}$/;
const MAX_BUNDLE_HTML_BYTES = 20 * 1024 * 1024;
const MAX_INLINE_ASSET_BYTES = 4 * 1024 * 1024;

export interface GuardedWorkspace {
  requestedDir: string;
  rootDir: string;
  name: string;
}

export async function prepareGuardedWorkspace(inputDir: string, createIfMissing = true): Promise<GuardedWorkspace> {
  const resolved = path.resolve(inputDir);
  try {
    const info = await lstat(resolved);
    if (info.isSymbolicLink()) {
      throw new Error("BRIDGE_WORKSPACE_SYMLINK_REJECTED");
    }
    if (!info.isDirectory()) {
      throw new Error("BRIDGE_WORKSPACE_NOT_DIRECTORY");
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT" && createIfMissing) {
      await mkdir(resolved, { recursive: true });
    } else {
      throw error;
    }
  }
  const canonical = await realpath(resolved);
  return {
    requestedDir: resolved,
    rootDir: canonical,
    name: path.basename(canonical) || "workspace",
  };
}

/**
 * Ensures any relative or absolute path resolves strictly inside the guarded workspace root,
 * rejecting path traversal (`..`) and symlinks escaping the workspace boundary.
 */
export async function resolvePathInsideWorkspace(rootDir: string, candidatePath: string): Promise<string> {
  const canonicalRoot = await realpath(rootDir);
  const target = path.isAbsolute(candidatePath) ? candidatePath : path.resolve(canonicalRoot, candidatePath);
  const relRaw = path.relative(canonicalRoot, target);
  if (relRaw.startsWith("..") || path.isAbsolute(relRaw)) {
    throw new Error("BRIDGE_PATH_ESCAPE_REJECTED");
  }
  const info = await lstat(target);
  if (info.isSymbolicLink()) {
    const resolvedTarget = await realpath(target);
    const relReal = path.relative(canonicalRoot, resolvedTarget);
    if (relReal.startsWith("..") || path.isAbsolute(relReal)) {
      throw new Error("BRIDGE_SYMLINK_ESCAPE_REJECTED");
    }
    return resolvedTarget;
  }
  const resolvedTarget = await realpath(target);
  const relReal = path.relative(canonicalRoot, resolvedTarget);
  if (relReal.startsWith("..") || path.isAbsolute(relReal)) {
    throw new Error("BRIDGE_PATH_ESCAPE_REJECTED");
  }
  return resolvedTarget;
}

async function runGit(cwd: string, args: string[], timeoutMs = 20_000): Promise<{ ok: boolean; stdout: string; stderr: string }> {
  try {
    const { stdout, stderr } = await execFileAsync("git", args, {
      cwd,
      timeout: timeoutMs,
      windowsHide: true,
      maxBuffer: 4 * 1024 * 1024,
    });
    return { ok: true, stdout: String(stdout ?? ""), stderr: String(stderr ?? "") };
  } catch (error) {
    const err = error as { stdout?: string; stderr?: string };
    return { ok: false, stdout: String(err.stdout ?? ""), stderr: String(err.stderr ?? "") };
  }
}

export async function ensureLocalGitCheckpoint(
  rootDir: string,
  seedHtml?: string,
): Promise<{ gitAvailable: boolean; seeded: boolean; headCommitSha: string | null }> {
  let seeded = false;
  const indexPath = path.join(rootDir, "index.html");
  if (seedHtml && seedHtml.trim()) {
    const exists = await stat(indexPath).then(() => true).catch(() => false);
    if (!exists) {
      await writeFile(indexPath, seedHtml, "utf8");
      seeded = true;
    }
  }

  const gitVer = await runGit(rootDir, ["--version"], 5_000);
  if (!gitVer.ok) {
    return { gitAvailable: false, seeded, headCommitSha: null };
  }

  const gitDir = path.join(rootDir, ".git");
  const hasGit = await stat(gitDir).then(() => true).catch(() => false);
  if (!hasGit) {
    const gitignorePath = path.join(rootDir, ".gitignore");
    const hasIgnore = await stat(gitignorePath).then(() => true).catch(() => false);
    if (!hasIgnore) {
      await writeFile(gitignorePath, "node_modules/\n.tmp/\n.cache/\n.mixel/\n*.log\n", "utf8");
    }
    await runGit(rootDir, ["init", "-b", "main"]);
    await runGit(rootDir, ["config", "user.name", "Mixel Bridge"]);
    await runGit(rootDir, ["config", "user.email", "bridge@mixel.invalid"]);
    await runGit(rootDir, ["add", "-A"]);
    await runGit(rootDir, ["commit", "--allow-empty", "-m", "chore: baseline workspace checkpoint"]);
  }

  const head = await runGit(rootDir, ["rev-parse", "HEAD"]);
  const sha = head.stdout.trim();
  return {
    gitAvailable: true,
    seeded,
    headCommitSha: head.ok && GIT_SHA_RE.test(sha) ? sha : null,
  };
}

export async function commitLocalTurnCheckpoint(
  rootDir: string,
  turnId: string,
  wip = false,
): Promise<{ changedFiles: string[]; commitSha: string | null }> {
  const status = await runGit(rootDir, ["status", "--porcelain"]);
  if (!status.ok) {
    return { changedFiles: [], commitSha: null };
  }
  const dirtyLines = status.stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (dirtyLines.length === 0) {
    const head = await runGit(rootDir, ["rev-parse", "HEAD"]);
    const sha = head.stdout.trim();
    return { changedFiles: [], commitSha: head.ok && GIT_SHA_RE.test(sha) ? sha : null };
  }

  await runGit(rootDir, ["add", "-A"]);
  const msg = wip ? `studio(bridge-wip): ${turnId}` : `studio(bridge): ${turnId}`;
  const commit = await runGit(rootDir, ["commit", "-m", msg]);
  if (!commit.ok) {
    // Fallback if user git config is missing on a fresh repo.
    await runGit(rootDir, ["config", "user.name", "Mixel Bridge"]);
    await runGit(rootDir, ["config", "user.email", "bridge@mixel.invalid"]);
    await runGit(rootDir, ["commit", "-m", msg]);
  }

  const head = await runGit(rootDir, ["rev-parse", "HEAD"]);
  const sha = head.stdout.trim();
  const diff = await runGit(rootDir, ["diff", "--name-only", "HEAD~1", "HEAD"]);
  const changedFiles = (diff.ok ? diff.stdout : dirtyLines.map((line) => line.slice(3)).join("\n"))
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter((item) => item && item !== ".gitignore")
    .slice(0, 50);

  return {
    changedFiles,
    commitSha: head.ok && GIT_SHA_RE.test(sha) ? sha : null,
  };
}

function isLocalRelativeAssetRef(ref: string): boolean {
  const trimmed = ref.trim();
  if (!trimmed || trimmed.startsWith("#")) return false;
  if (/^(?:https?:|data:|blob:|mailto:|javascript:|\/\/)/i.test(trimmed)) return false;
  return true;
}

function stripQueryAndHash(ref: string): string {
  return ref.split(/[?#]/, 1)[0] ?? ref;
}

/**
 * Read-only packager producing a self-contained preview HTML from local workspace files
 * (dist/index.html or index.html) by safely inlining local relative CSS and JS references.
 * Never executes project build scripts or escapes workspace root.
 */
export async function bundleLocalPreviewHtml(rootDir: string): Promise<{
  ok: boolean;
  entry?: string;
  html?: string;
  error?: string;
}> {
  const candidates = ["dist/index.html", "index.html"];
  let entryPath: string | null = null;
  let entryRel = "";
  for (const rel of candidates) {
    try {
      const resolved = await resolvePathInsideWorkspace(rootDir, rel);
      const info = await stat(resolved);
      if (info.isFile()) {
        entryPath = resolved;
        entryRel = rel;
        break;
      }
    } catch {
      // Candidate absent or invalid.
    }
  }

  if (!entryPath) {
    return { ok: false, error: "MISSING_INDEX_HTML" };
  }

  const entryDir = path.dirname(entryPath);
  let html = await readFile(entryPath, "utf8");

  // Inline local relative <link rel="stylesheet" href="...">
  const linkMatches = Array.from(
    html.matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*\/?>/gi),
  );
  for (const match of linkMatches) {
    const rawHref = match[1] ?? "";
    if (!isLocalRelativeAssetRef(rawHref)) continue;
    const clean = stripQueryAndHash(rawHref);
    try {
      const target = await resolvePathInsideWorkspace(rootDir, path.resolve(entryDir, clean));
      const info = await stat(target);
      if (!info.isFile() || info.size > MAX_INLINE_ASSET_BYTES) continue;
      const css = await readFile(target, "utf8");
      html = html.replace(match[0], `<style data-mixel-inline="${clean}">\n${css}\n</style>`);
    } catch {
      // Leave unresolvable link intact.
    }
  }

  // Inline local relative classic <script src="..."></script> (skip external or ES modules with imports)
  const scriptMatches = Array.from(
    html.matchAll(/<script\b([^>]*)\bsrc=["']([^"']+)["']([^>]*)><\/script>/gi),
  );
  for (const match of scriptMatches) {
    const attrs = `${match[1] ?? ""} ${match[3] ?? ""}`;
    const rawSrc = match[2] ?? "";
    if (!isLocalRelativeAssetRef(rawSrc)) continue;
    const clean = stripQueryAndHash(rawSrc);
    try {
      const target = await resolvePathInsideWorkspace(rootDir, path.resolve(entryDir, clean));
      const info = await stat(target);
      if (!info.isFile() || info.size > MAX_INLINE_ASSET_BYTES) continue;
      const js = await readFile(target, "utf8");
      const isModule = /\btype=["']module["']/i.test(attrs);
      // Only inline ES module scripts that do not contain relative static imports.
      if (isModule && /\b(?:import|export)\s+[\s\S]*?from\s+["']\./.test(js)) continue;
      const safeJs = js.replaceAll("</script>", "<\\/script>");
      html = html.replace(
        match[0],
        `<script${isModule ? ' type="module"' : ""} data-mixel-inline="${clean}">\n${safeJs}\n</script>`,
      );
    } catch {
      // Leave unresolvable script intact.
    }
  }

  // Auto-embed top-level tuning.json into single-file preview if not already embedded.
  if (!extractEmbeddedTuning(html)) {
    for (const rel of [path.posix.join(path.posix.dirname(entryRel), "tuning.json").replace(/^\.\//, ""), "tuning.json"]) {
      try {
        const resolved = await resolvePathInsideWorkspace(rootDir, rel);
        const info = await stat(resolved);
        if (!info.isFile() || info.size > MIXEL_TUNING_MAX_BYTES) continue;
        const parsed = parseMixelTuning(JSON.parse(await readFile(resolved, "utf8")));
        const tag = `<script id="${MIXEL_TUNING_SCRIPT_ID}" type="application/json">\n${JSON.stringify(parsed, null, 2).replace(/<\//g, "<\\/")}\n</script>`;
        html = /<\/head>/i.test(html) ? html.replace(/<\/head>/i, `${tag}\n</head>`) : `${tag}\n${html}`;
        break;
      } catch {
        // Optional or invalid tuning.json; do not block preview bundling.
      }
    }
  }

  if (Buffer.byteLength(html, "utf8") > MAX_BUNDLE_HTML_BYTES) {
    return { ok: false, error: "BUNDLE_TOO_LARGE" };
  }
  return { ok: true, entry: entryRel, html };
}

async function readGitBlob(rootDir: string, commitSha: string, relPath: string): Promise<string | null> {
  const res = await runGit(rootDir, ["show", `${commitSha}:${relPath}`]);
  return res.ok ? res.stdout : null;
}

async function listCommitChangedPaths(rootDir: string, baseSha: string, headSha: string): Promise<string[]> {
  if (!GIT_SHA_RE.test(baseSha) || !GIT_SHA_RE.test(headSha)) {
    throw new Error("INVALID_GIT_SHA");
  }
  const res = await runGit(rootDir, ["diff", "--name-only", baseSha, headSha]);
  if (!res.ok) {
    throw new Error(`GIT_DIFF_FAILED:${res.stderr.trim()}`);
  }
  return res.stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith(".mixel/") && line !== ".gitignore")
    .slice(0, 100);
}

/**
 * Computes per-file Unified Diffs between two verified Git commit SHAs inside a guarded workspace.
 */
export async function readTurnGitDiff(
  rootDir: string,
  baseSha: string,
  headSha: string,
  contextLines = 3,
): Promise<{
  baseSha: string;
  headSha: string;
  files: FileUnifiedDiff[];
  totalAdded: number;
  totalRemoved: number;
}> {
  const paths = await listCommitChangedPaths(rootDir, baseSha, headSha);
  const beforeFiles: Record<string, string> = {};
  const afterFiles: Record<string, string> = {};
  for (const relPath of paths) {
    const before = await readGitBlob(rootDir, baseSha, relPath);
    const after = await readGitBlob(rootDir, headSha, relPath);
    if (before !== null) beforeFiles[relPath] = before;
    if (after !== null) afterFiles[relPath] = after;
  }
  const diff = buildMultiFileDiff(beforeFiles, afterFiles, contextLines);
  return {
    baseSha,
    headSha,
    ...diff,
  };
}

/**
 * Reverts a single AI turn (`baseSha -> headSha`) inside a guarded workspace while
 * protecting any file manually edited by the author since `headSha`.
 *
 * Conflicted files are NEVER overwritten unless explicitly listed in `forceOverwritePaths`.
 */
export async function conflictSafeRevertTurn(
  rootDir: string,
  baseSha: string,
  headSha: string,
  options: {
    forceOverwritePaths?: readonly string[];
    dryRun?: boolean;
    commitMessage?: string;
  } = {},
): Promise<{
  plan: ConflictSafeUndoPlan;
  revertedPaths: string[];
  preservedConflictPaths: string[];
  commitSha: string | null;
}> {
  const paths = await listCommitChangedPaths(rootDir, baseSha, headSha);
  const beforeFiles: Record<string, string> = {};
  const afterFiles: Record<string, string> = {};
  const currentFiles: Record<string, string> = {};

  for (const relPath of paths) {
    const before = await readGitBlob(rootDir, baseSha, relPath);
    const after = await readGitBlob(rootDir, headSha, relPath);
    if (before !== null) beforeFiles[relPath] = before;
    if (after !== null) afterFiles[relPath] = after;
    try {
      const resolved = await resolvePathInsideWorkspace(rootDir, relPath);
      const info = await stat(resolved);
      if (info.isFile()) {
        currentFiles[relPath] = await readFile(resolved, "utf8");
      }
    } catch {
      // File absent on disk right now.
    }
  }

  const applied = applyConflictSafeUndo({
    beforeFiles,
    afterFiles,
    currentFiles,
    forceOverwritePaths: options.forceOverwritePaths,
  });

  if (options.dryRun) {
    return {
      plan: applied.plan,
      revertedPaths: applied.revertedPaths,
      preservedConflictPaths: applied.preservedConflictPaths,
      commitSha: null,
    };
  }

  for (const relPath of applied.revertedPaths) {
    const target = await resolvePathInsideWorkspace(rootDir, relPath);
    if (Object.prototype.hasOwnProperty.call(applied.nextFiles, relPath)) {
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, applied.nextFiles[relPath]!, "utf8");
    } else {
      await unlink(target).catch(() => {});
    }
  }

  let commitSha: string | null = null;
  if (applied.revertedPaths.length > 0 && options.commitMessage) {
    await runGit(rootDir, ["add", "--", ...applied.revertedPaths]);
    const commitRes = await runGit(rootDir, ["commit", "-m", options.commitMessage]);
    if (commitRes.ok) {
      const headRes = await runGit(rootDir, ["rev-parse", "HEAD"]);
      const sha = headRes.stdout.trim();
      if (headRes.ok && GIT_SHA_RE.test(sha)) commitSha = sha;
    }
  }

  return {
    plan: applied.plan,
    revertedPaths: applied.revertedPaths,
    preservedConflictPaths: applied.preservedConflictPaths,
    commitSha,
  };
}

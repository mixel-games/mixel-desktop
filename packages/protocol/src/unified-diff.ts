/**
 * Line-level Unified Diff builder and conflict-safe turn undo planner.
 *
 * Pure isomorphic TypeScript usable in API, CLI/Bridge daemon, and Web Studio UI.
 * Conflict-safe undo guarantees author manual edits made after an AI turn are
 * NEVER silently overwritten when reverting a turn.
 */

export interface UnifiedDiffLine {
  kind: "context" | "add" | "remove";
  oldLine: number | null;
  newLine: number | null;
  text: string;
}

export interface UnifiedDiffHunk {
  oldStart: number;
  oldCount: number;
  newStart: number;
  newCount: number;
  header: string;
  lines: UnifiedDiffLine[];
}

export interface FileUnifiedDiff {
  path: string;
  status: "added" | "deleted" | "modified" | "unchanged";
  added: number;
  removed: number;
  truncated: boolean;
  hunks: UnifiedDiffHunk[];
  patch: string;
}

const MAX_LCS_MATRIX_CELLS = 1_600_000;

function splitLines(text: string): string[] {
  if (!text) return [];
  const normalized = text.replace(/\r\n/g, "\n");
  const parts = normalized.split("\n");
  if (parts.length > 0 && parts[parts.length - 1] === "") {
    parts.pop();
  }
  return parts;
}

interface RawEditOp {
  kind: "context" | "add" | "remove";
  text: string;
  oldLine: number | null;
  newLine: number | null;
}

function computeLineOps(beforeLines: string[], afterLines: string[]): { ops: RawEditOp[]; truncated: boolean } {
  // Trim common prefix and suffix first so large files with localized edits stay fast & exact.
  let prefix = 0;
  const minLen = Math.min(beforeLines.length, afterLines.length);
  while (prefix < minLen && beforeLines[prefix] === afterLines[prefix]) {
    prefix++;
  }

  let suffix = 0;
  while (
    suffix < minLen - prefix &&
    beforeLines[beforeLines.length - 1 - suffix] === afterLines[afterLines.length - 1 - suffix]
  ) {
    suffix++;
  }

  const midA = beforeLines.slice(prefix, beforeLines.length - suffix);
  const midB = afterLines.slice(prefix, afterLines.length - suffix);

  const ops: RawEditOp[] = [];
  for (let i = 0; i < prefix; i++) {
    ops.push({ kind: "context", text: beforeLines[i]!, oldLine: i + 1, newLine: i + 1 });
  }

  let truncated = false;
  if (midA.length === 0 && midB.length === 0) {
    // identical
  } else if (midA.length * midB.length > MAX_LCS_MATRIX_CELLS) {
    // Fallback for massive minified single-block replacements: emit clean replace hunk without OOM.
    truncated = true;
    for (let i = 0; i < midA.length; i++) {
      ops.push({ kind: "remove", text: midA[i]!, oldLine: prefix + i + 1, newLine: null });
    }
    for (let j = 0; j < midB.length; j++) {
      ops.push({ kind: "add", text: midB[j]!, oldLine: null, newLine: prefix + j + 1 });
    }
  } else {
    const m = midA.length;
    const n = midB.length;
    const dp = new Int32Array((m + 1) * (n + 1));
    const stride = n + 1;
    for (let i = m - 1; i >= 0; i--) {
      const a = midA[i]!;
      const row = i * stride;
      const nextRow = (i + 1) * stride;
      for (let j = n - 1; j >= 0; j--) {
        if (a === midB[j]) {
          dp[row + j] = dp[nextRow + j + 1]! + 1;
        } else {
          const down = dp[nextRow + j]!;
          const right = dp[row + j + 1]!;
          dp[row + j] = down >= right ? down : right;
        }
      }
    }

    let i = 0;
    let j = 0;
    while (i < m && j < n) {
      if (midA[i] === midB[j]) {
        ops.push({ kind: "context", text: midA[i]!, oldLine: prefix + i + 1, newLine: prefix + j + 1 });
        i++;
        j++;
      } else if (dp[(i + 1) * stride + j]! >= dp[i * stride + j + 1]!) {
        ops.push({ kind: "remove", text: midA[i]!, oldLine: prefix + i + 1, newLine: null });
        i++;
      } else {
        ops.push({ kind: "add", text: midB[j]!, oldLine: null, newLine: prefix + j + 1 });
        j++;
      }
    }
    while (i < m) {
      ops.push({ kind: "remove", text: midA[i]!, oldLine: prefix + i + 1, newLine: null });
      i++;
    }
    while (j < n) {
      ops.push({ kind: "add", text: midB[j]!, oldLine: null, newLine: prefix + j + 1 });
      j++;
    }
  }

  for (let k = 0; k < suffix; k++) {
    const oldIdx = beforeLines.length - suffix + k;
    const newIdx = afterLines.length - suffix + k;
    ops.push({ kind: "context", text: beforeLines[oldIdx]!, oldLine: oldIdx + 1, newLine: newIdx + 1 });
  }

  return { ops, truncated };
}

export function buildUnifiedDiff(
  before: string | null,
  after: string | null,
  filePath: string,
  contextLines = 3,
): FileUnifiedDiff {
  const beforeLines = before === null ? [] : splitLines(before);
  const afterLines = after === null ? [] : splitLines(after);
  const status: FileUnifiedDiff["status"] =
    before === null && after !== null
      ? "added"
      : before !== null && after === null
        ? "deleted"
        : before === after
          ? "unchanged"
          : "modified";

  if (status === "unchanged") {
    return { path: filePath, status, added: 0, removed: 0, truncated: false, hunks: [], patch: "" };
  }

  const { ops, truncated } = computeLineOps(beforeLines, afterLines);
  const ctx = Math.max(0, Math.min(20, Math.floor(contextLines)));

  // Identify changed op indices and group into context-bounded hunks.
  const changedIndices: number[] = [];
  let added = 0;
  let removed = 0;
  for (let idx = 0; idx < ops.length; idx++) {
    const kind = ops[idx]!.kind;
    if (kind !== "context") {
      changedIndices.push(idx);
      if (kind === "add") added++;
      else removed++;
    }
  }

  const ranges: Array<[number, number]> = [];
  for (const idx of changedIndices) {
    const start = Math.max(0, idx - ctx);
    const end = Math.min(ops.length - 1, idx + ctx);
    const prev = ranges[ranges.length - 1];
    if (prev && start <= prev[1] + 1) {
      prev[1] = Math.max(prev[1], end);
    } else {
      ranges.push([start, end]);
    }
  }

  const hunks: UnifiedDiffHunk[] = ranges.map(([start, end]) => {
    const slice = ops.slice(start, end + 1);
    let oldCount = 0;
    let newCount = 0;
    let oldStart = 0;
    let newStart = 0;
    for (const line of slice) {
      if (line.kind !== "add") {
        if (oldStart === 0 && line.oldLine !== null) oldStart = line.oldLine;
        oldCount++;
      }
      if (line.kind !== "remove") {
        if (newStart === 0 && line.newLine !== null) newStart = line.newLine;
        newCount++;
      }
    }
    if (oldStart === 0) oldStart = oldCount === 0 ? Math.max(0, start) : 1;
    if (newStart === 0) newStart = newCount === 0 ? Math.max(0, start) : 1;
    const header = `@@ -${oldStart},${oldCount} +${newStart},${newCount} @@`;
    return {
      oldStart,
      oldCount,
      newStart,
      newCount,
      header,
      lines: slice,
    };
  });

  const patchLines = [
    `--- ${before === null ? "/dev/null" : `a/${filePath}`}`,
    `+++ ${after === null ? "/dev/null" : `b/${filePath}`}`,
  ];
  for (const hunk of hunks) {
    patchLines.push(hunk.header);
    for (const line of hunk.lines) {
      const prefix = line.kind === "add" ? "+" : line.kind === "remove" ? "-" : " ";
      patchLines.push(`${prefix}${line.text}`);
    }
  }

  return {
    path: filePath,
    status,
    added,
    removed,
    truncated,
    hunks,
    patch: patchLines.join("\n"),
  };
}

export function buildMultiFileDiff(
  beforeFiles: Readonly<Record<string, string>>,
  afterFiles: Readonly<Record<string, string>>,
  contextLines = 3,
): { files: FileUnifiedDiff[]; totalAdded: number; totalRemoved: number } {
  const allPaths = Array.from(new Set([...Object.keys(beforeFiles), ...Object.keys(afterFiles)])).sort();
  const files: FileUnifiedDiff[] = [];
  let totalAdded = 0;
  let totalRemoved = 0;
  for (const filePath of allPaths) {
    const before = Object.prototype.hasOwnProperty.call(beforeFiles, filePath) ? beforeFiles[filePath]! : null;
    const after = Object.prototype.hasOwnProperty.call(afterFiles, filePath) ? afterFiles[filePath]! : null;
    const diff = buildUnifiedDiff(before, after, filePath, contextLines);
    if (diff.status !== "unchanged") {
      files.push(diff);
      totalAdded += diff.added;
      totalRemoved += diff.removed;
    }
  }
  return { files, totalAdded, totalRemoved };
}

export type ConflictUndoFileStatus =
  | "clean-restore"
  | "clean-delete"
  | "already-reverted"
  | "conflict-manual-edit";

export interface ConflictUndoFilePlan {
  path: string;
  status: ConflictUndoFileStatus;
  reason: string;
  /** Unified diff from the AI post-turn state to the author's current manual state (present on conflicts). */
  manualEditDiff?: FileUnifiedDiff;
}

export interface ConflictSafeUndoPlan {
  canCleanRevertAll: boolean;
  cleanPaths: string[];
  alreadyRevertedPaths: string[];
  conflicts: ConflictUndoFilePlan[];
  entries: ConflictUndoFilePlan[];
}

/**
 * Plans a conflict-safe undo of a single AI turn (`beforeFiles -> afterFiles`)
 * against the current working tree (`currentFiles`).
 *
 * Any file modified manually after the AI turn (`current !== after` and `current !== before`)
 * is flagged as `conflict-manual-edit` so manual edits are NEVER silently overwritten.
 */
export function planConflictSafeUndo(params: {
  beforeFiles: Readonly<Record<string, string>>;
  afterFiles: Readonly<Record<string, string>>;
  currentFiles: Readonly<Record<string, string>>;
}): ConflictSafeUndoPlan {
  const touchedPaths = Array.from(
    new Set([...Object.keys(params.beforeFiles), ...Object.keys(params.afterFiles)]),
  ).sort();

  const entries: ConflictUndoFilePlan[] = [];
  const cleanPaths: string[] = [];
  const alreadyRevertedPaths: string[] = [];
  const conflicts: ConflictUndoFilePlan[] = [];

  for (const filePath of touchedPaths) {
    const hadBefore = Object.prototype.hasOwnProperty.call(params.beforeFiles, filePath);
    const hadAfter = Object.prototype.hasOwnProperty.call(params.afterFiles, filePath);
    const before = hadBefore ? params.beforeFiles[filePath]! : null;
    const after = hadAfter ? params.afterFiles[filePath]! : null;
    if (before === after) continue;

    const hasCurrent = Object.prototype.hasOwnProperty.call(params.currentFiles, filePath);
    const current = hasCurrent ? params.currentFiles[filePath]! : null;

    if (current === before) {
      const entry: ConflictUndoFilePlan = {
        path: filePath,
        status: "already-reverted",
        reason: "File already matches the pre-turn state.",
      };
      entries.push(entry);
      alreadyRevertedPaths.push(filePath);
      continue;
    }

    if (current === after) {
      const entry: ConflictUndoFilePlan = {
        path: filePath,
        status: before === null ? "clean-delete" : "clean-restore",
        reason:
          before === null
            ? "File was added by this AI turn and untouched since; safe to delete."
            : "File matches the AI turn output and has no subsequent manual edits; safe to restore.",
      };
      entries.push(entry);
      cleanPaths.push(filePath);
      continue;
    }

    const entry: ConflictUndoFilePlan = {
      path: filePath,
      status: "conflict-manual-edit",
      reason: "File was manually edited after this AI turn; preserving manual edits unless explicitly overwritten.",
      manualEditDiff: buildUnifiedDiff(after, current, filePath, 3),
    };
    entries.push(entry);
    conflicts.push(entry);
  }

  return {
    canCleanRevertAll: conflicts.length === 0,
    cleanPaths,
    alreadyRevertedPaths,
    conflicts,
    entries,
  };
}

/**
 * Applies a conflict-safe undo to an in-memory file map:
 * - Cleanly reverts all unconflicted files touched by the turn.
 * - Preserves conflicted files untouched UNLESS their path is explicitly passed in `forceOverwritePaths`.
 */
export function applyConflictSafeUndo(params: {
  beforeFiles: Readonly<Record<string, string>>;
  afterFiles: Readonly<Record<string, string>>;
  currentFiles: Readonly<Record<string, string>>;
  forceOverwritePaths?: readonly string[];
}): {
  plan: ConflictSafeUndoPlan;
  nextFiles: Record<string, string>;
  revertedPaths: string[];
  preservedConflictPaths: string[];
} {
  const plan = planConflictSafeUndo(params);
  const forceSet = new Set(params.forceOverwritePaths ?? []);
  const nextFiles: Record<string, string> = { ...params.currentFiles };
  const revertedPaths: string[] = [];
  const preservedConflictPaths: string[] = [];

  for (const entry of plan.entries) {
    if (entry.status === "already-reverted") continue;
    if (entry.status === "conflict-manual-edit" && !forceSet.has(entry.path)) {
      preservedConflictPaths.push(entry.path);
      continue;
    }
    if (Object.prototype.hasOwnProperty.call(params.beforeFiles, entry.path)) {
      nextFiles[entry.path] = params.beforeFiles[entry.path]!;
    } else {
      delete nextFiles[entry.path];
    }
    revertedPaths.push(entry.path);
  }

  return {
    plan,
    nextFiles,
    revertedPaths,
    preservedConflictPaths,
  };
}

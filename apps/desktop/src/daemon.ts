import { execFile } from "node:child_process";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { promisify } from "node:util";
import { zipSync } from "fflate";
import {
  EXPORT_CHANNEL_TARGETS,
  isExportChannelTarget,
  parseMixelTuning,
  prepareChannelExport,
  type ExportChannelTarget,
} from "@mixel/protocol";
import {
  commitLocalTurnCheckpoint,
  conflictSafeRevertTurn,
  createDefaultLocalHarnessDrivers,
  detectAllLocalHarnesses,
  ensureLocalGitCheckpoint,
  prepareGuardedWorkspace,
  readTurnGitDiff,
  resolvePathInsideWorkspace,
  startLocalPreviewServer,
  type LocalPreviewHandle,
} from "@mixel/bridge-core";
import { LocalRoomLab, type LocalRoomLabSummary } from "./room-lab.js";
import { validateDesktopWorkspaceDir } from "./security.js";
import type {
  DesktopAssetEntry,
  DesktopCommitSummary,
  DesktopHarnessId,
  DesktopHarnessStatus,
  DesktopTurnStreamEvent,
  DesktopWorkspaceInspection,
} from "./types.js";

const execFileAsync = promisify(execFile);
const MAX_BODY_BYTES = 1 * 1024 * 1024;
const MAX_READ_FILE_BYTES = 256 * 1024;
const IGNORED_EXPORT_DIRS = new Set([".git", ".mixel", ".newgames", "node_modules", ".tmp", ".cache"]);
const ASSET_EXT_RE = /\.(?:png|jpe?g|webp|gif|svg|mp3|ogg|wav|glb|gltf|json|woff2?)$/i;

export interface DesktopLocalDaemonHandle {
  url: string;
  port: number;
  token: string;
  listHarnesses: () => Promise<DesktopHarnessStatus[]>;
  registerWorkspace: (dirPath: string) => Promise<{ workspaceDir: string; name: string; headCommitSha: string | null }>;
  openPreview: (dirPath: string) => Promise<{ url: string; port: number }>;
  inspectWorkspace: (dirPath: string) => Promise<DesktopWorkspaceInspection>;
  readWorkspaceFile: (dirPath: string, relPath: string) => Promise<{ relPath: string; content: string; bytes: number }>;
  saveTuning: (
    dirPath: string,
    values: Record<string, number | boolean | string>,
  ) => Promise<{ ok: boolean; headCommitSha: string | null }>;
  runLocalTurn: (input: {
    workspaceDir: string;
    harness: DesktopHarnessId;
    prompt: string;
    modelId?: string;
    onEvent: (payload: DesktopTurnStreamEvent) => void;
  }) => Promise<{ turnId: string; baseSha: string | null; headSha: string | null; changedFiles: string[]; assistantReply: string }>;
  cancelLocalTurn: (turnId: string) => boolean;
  readTurnDiff: (dirPath: string, baseSha: string, headSha: string) => ReturnType<typeof readTurnGitDiff>;
  undoTurn: (
    dirPath: string,
    baseSha: string,
    headSha: string,
    forceOverwritePaths?: string[],
  ) => ReturnType<typeof conflictSafeRevertTurn>;
  exportWorkspace: (
    dirPath: string,
    target: ExportChannelTarget,
    title?: string,
    orientation?: "landscape" | "portrait",
  ) => Promise<{ ok: boolean; outputPath: string; archiveBytes: number; report: ReturnType<typeof prepareChannelExport>["report"] }>;
  roomLabList: () => LocalRoomLabSummary[];
  roomLabInjectBot: (roomKey: string) => unknown;
  roomLabBackfillNow: (roomKey: string) => unknown[];
  roomLabReset: (roomKey: string) => boolean;
  close: () => Promise<void>;
}

function hashToken(raw: string): Buffer {
  return createHash("sha256").update(raw, "utf8").digest();
}

function sendJson(res: http.ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  res.end(payload);
}

async function readJsonBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.byteLength;
    if (total > MAX_BODY_BYTES) throw new Error("PAYLOAD_TOO_LARGE");
    chunks.push(buf);
  }
  if (chunks.length === 0) return {};
  const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("INVALID_JSON_BODY");
  }
  return parsed as Record<string, unknown>;
}

async function collectStaticFiles(rootDir: string, currentDir = rootDir, prefix = ""): Promise<Record<string, Uint8Array>> {
  const out: Record<string, Uint8Array> = Object.create(null);
  const entries = await readdir(currentDir, { withFileTypes: true });
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) {
      if (IGNORED_EXPORT_DIRS.has(entry.name) || entry.name.startsWith(".")) continue;
      const nested = await collectStaticFiles(
        rootDir,
        path.join(currentDir, entry.name),
        prefix ? `${prefix}/${entry.name}` : entry.name,
      );
      Object.assign(out, nested);
    } else if (entry.isFile()) {
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      const full = path.join(currentDir, entry.name);
      const info = await stat(full);
      if (info.size <= 10 * 1024 * 1024) {
        out[rel] = new Uint8Array(await readFile(full));
      }
    }
  }
  return out;
}

async function listWorkspaceFilesSummary(
  rootDir: string,
  currentDir = rootDir,
  prefix = "",
  limit = 200,
): Promise<Array<{ relPath: string; bytes: number }>> {
  const results: Array<{ relPath: string; bytes: number }> = [];
  const entries = await readdir(currentDir, { withFileTypes: true }).catch(() => []);
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (results.length >= limit) break;
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) {
      if (IGNORED_EXPORT_DIRS.has(entry.name) || entry.name.startsWith(".")) continue;
      const nested = await listWorkspaceFilesSummary(
        rootDir,
        path.join(currentDir, entry.name),
        prefix ? `${prefix}/${entry.name}` : entry.name,
        limit - results.length,
      );
      results.push(...nested);
    } else if (entry.isFile()) {
      const full = path.join(currentDir, entry.name);
      const info = await stat(full).catch(() => null);
      if (info) {
        results.push({ relPath: prefix ? `${prefix}/${entry.name}` : entry.name, bytes: info.size });
      }
    }
  }
  return results;
}

async function listWorkspaceAssets(rootDir: string, regularFiles: Array<{ relPath: string; bytes: number }>): Promise<DesktopAssetEntry[]> {
  const assets: DesktopAssetEntry[] = [];
  const stagedDir = path.join(rootDir, ".mixel", "assets");
  const stagedEntries = await readdir(stagedDir, { withFileTypes: true }).catch(() => []);
  for (const entry of stagedEntries) {
    if (!entry.isFile() || entry.isSymbolicLink()) continue;
    const info = await stat(path.join(stagedDir, entry.name)).catch(() => null);
    if (info) {
      assets.push({
        relPath: `.mixel/assets/${entry.name}`,
        name: entry.name,
        bytes: info.size,
        staged: true,
      });
    }
  }
  for (const f of regularFiles) {
    if (ASSET_EXT_RE.test(f.relPath) && f.relPath !== "tuning.json" && f.relPath !== "package.json") {
      assets.push({
        relPath: f.relPath,
        name: path.basename(f.relPath),
        bytes: f.bytes,
        staged: false,
      });
    }
  }
  return assets.slice(0, 100);
}

async function readRecentGitCommits(rootDir: string, count = 20): Promise<DesktopCommitSummary[]> {
  try {
    const { stdout } = await execFileAsync("git", ["log", `-n`, String(count), "--pretty=format:%H%x1f%h%x1f%s%x1f%cI"], {
      cwd: rootDir,
      timeout: 8_000,
      windowsHide: true,
    });
    return String(stdout ?? "")
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => {
        const [sha = "", shortSha = "", message = "", date = ""] = line.split("\x1f");
        return { sha, shortSha, message, date };
      })
      .filter((c) => c.sha.length === 40);
  } catch {
    return [];
  }
}

/**
 * Starts the embedded Desktop v2 local compute daemon on `127.0.0.1:0` (loopback-only).
 * Authenticated by a per-launch 256-bit random Bearer token verified via `timingSafeEqual`.
 */
export async function startDesktopLocalDaemon(options: {
  env?: NodeJS.ProcessEnv;
} = {}): Promise<DesktopLocalDaemonHandle> {
  const env = options.env ?? process.env;
  const token = `mxl_dmn_${randomBytes(32).toString("hex")}`;
  const expectedTokenHash = hashToken(token);
  const allowedWorkspaces = new Set<string>();
  const previews = new Map<string, LocalPreviewHandle>();
  const activeTurns = new Map<string, AbortController>();
  const drivers = createDefaultLocalHarnessDrivers();
  const roomLab = new LocalRoomLab();

  function verifyAuth(req: http.IncomingMessage): boolean {
    const auth = req.headers.authorization ?? "";
    const match = /^Bearer\s+(\S+)\s*$/i.exec(auth);
    if (!match?.[1]) return false;
    const candidateHash = hashToken(match[1]);
    return candidateHash.length === expectedTokenHash.length && timingSafeEqual(candidateHash, expectedTokenHash);
  }

  async function listHarnesses(): Promise<DesktopHarnessStatus[]> {
    const detected = await detectAllLocalHarnesses(drivers, env);
    return detected.map((h) => ({
      id: h.id,
      label: h.label,
      available: h.available,
      version: h.version ?? null,
    }));
  }

  async function registerWorkspace(inputDir: string) {
    const validated = await validateDesktopWorkspaceDir(inputDir);
    const guarded = await prepareGuardedWorkspace(validated, false);
    const git = await ensureLocalGitCheckpoint(guarded.rootDir);
    allowedWorkspaces.add(guarded.rootDir);
    return {
      workspaceDir: guarded.rootDir,
      name: guarded.name,
      headCommitSha: git.headCommitSha,
    };
  }

  async function openPreview(inputDir: string): Promise<{ url: string; port: number }> {
    const registered = await registerWorkspace(inputDir);
    const existing = previews.get(registered.workspaceDir);
    if (existing) {
      return { url: existing.url, port: Number(new URL(existing.url).port) };
    }
    const handle = await startLocalPreviewServer(registered.workspaceDir);
    previews.set(registered.workspaceDir, handle);
    return { url: handle.url, port: Number(new URL(handle.url).port) };
  }

  async function inspectWorkspace(inputDir: string): Promise<DesktopWorkspaceInspection> {
    const registered = await registerWorkspace(inputDir);
    const preview = await openPreview(registered.workspaceDir);
    const files = await listWorkspaceFilesSummary(registered.workspaceDir);
    const assets = await listWorkspaceAssets(registered.workspaceDir, files);
    const commits = await readRecentGitCommits(registered.workspaceDir);
    let tuning: DesktopWorkspaceInspection["tuning"] = null;
    try {
      const tuningPath = await resolvePathInsideWorkspace(registered.workspaceDir, "tuning.json");
      const raw = JSON.parse(await readFile(tuningPath, "utf8")) as unknown;
      const parsed = parseMixelTuning(raw);
      tuning = parsed as unknown as DesktopWorkspaceInspection["tuning"];
    } catch {
      tuning = null;
    }
    return {
      workspaceDir: registered.workspaceDir,
      name: registered.name,
      previewUrl: preview.url,
      headCommitSha: commits[0]?.sha ?? registered.headCommitSha,
      files,
      assets,
      commits,
      tuning,
    };
  }

  async function readWorkspaceFile(inputDir: string, relPath: string) {
    const registered = await registerWorkspace(inputDir);
    const target = await resolvePathInsideWorkspace(registered.workspaceDir, relPath);
    const info = await stat(target);
    if (!info.isFile()) throw new Error("NOT_A_FILE");
    if (info.size > MAX_READ_FILE_BYTES) {
      return { relPath, content: `// File too large for inline preview (${info.size} bytes)`, bytes: info.size };
    }
    const content = await readFile(target, "utf8");
    return { relPath, content, bytes: info.size };
  }

  async function saveTuning(
    inputDir: string,
    values: Record<string, number | boolean | string>,
  ): Promise<{ ok: boolean; headCommitSha: string | null }> {
    const registered = await registerWorkspace(inputDir);
    const tuningPath = await resolvePathInsideWorkspace(registered.workspaceDir, "tuning.json");
    const raw = JSON.parse(await readFile(tuningPath, "utf8")) as unknown;
    const parsed = parseMixelTuning(raw);
    const updatedParams = parsed.params.map((p) => {
      const nextVal = values[p.key];
      if (nextVal === undefined) return p;
      if (p.type === "number" && typeof nextVal === "number" && Number.isFinite(nextVal)) {
        return { ...p, default: Math.min(p.max, Math.max(p.min, nextVal)) };
      }
      if (p.type === "boolean" && typeof nextVal === "boolean") {
        return { ...p, default: nextVal };
      }
      if ((p.type === "color" || p.type === "select") && typeof nextVal === "string") {
        return { ...p, default: nextVal };
      }
      return p;
    });
    const nextSchema = parseMixelTuning({ ...parsed, params: updatedParams });
    await writeFile(tuningPath, `${JSON.stringify(nextSchema, null, 2)}\n`, "utf8");
    const commit = await commitLocalTurnCheckpoint(registered.workspaceDir, `tuning_${Date.now().toString(36)}`);
    return { ok: true, headCommitSha: commit.commitSha };
  }

  async function runLocalTurn(input: {
    workspaceDir: string;
    harness: DesktopHarnessId;
    prompt: string;
    modelId?: string;
    onEvent: (payload: DesktopTurnStreamEvent) => void;
  }) {
    const registered = await registerWorkspace(input.workspaceDir);
    const driver = drivers.get(input.harness);
    if (!driver) {
      throw new Error(`UNKNOWN_HARNESS:${input.harness}`);
    }
    const detected = await driver.detect(env);
    if (!detected.available) {
      throw new Error(`HARNESS_NOT_INSTALLED:${driver.label}`);
    }

    const turnId = `turn_${Date.now().toString(36)}_${randomBytes(3).toString("hex")}`;
    const controller = new AbortController();
    activeTurns.set(turnId, controller);

    const pre = await ensureLocalGitCheckpoint(registered.workspaceDir);
    const baseSha = pre.headCommitSha;
    input.onEvent({
      turnId,
      workspaceDir: registered.workspaceDir,
      event: { type: "turn.started", harness: input.harness, baseSha },
    });

    try {
      const instruction = [
        "You are Mixel Studio Desktop local game builder.",
        "Edit the game files in the current workspace cleanly so `index.html` runs standalone in a sandboxed browser iframe (no external CDN required).",
        "If `vendor/mixel-toy-runtime.js` exists, reuse `window.THREE`, `window.MixelAvatar3D` (createToyAvatar, createMixelHdrPipeline, brick-kit), and `window.MIXEL.room` for 3D Direction A+ Designer Toy games, and preserve the `playlab-host` (`mixel-avatar-sync` / `mixel-avatar-action`) and `mixel-tuning-host` postMessage bridges.",
      ].join(" ");
      const res = await driver.runTurn({
        workspaceDir: registered.workspaceDir,
        turnId,
        modelId: input.modelId?.trim() || "default",
        instruction,
        prompt: input.prompt,
        signal: controller.signal,
        env,
        onEvent: (ev) => {
          input.onEvent({ turnId, workspaceDir: registered.workspaceDir, event: ev });
        },
      });
      const post = await commitLocalTurnCheckpoint(registered.workspaceDir, turnId);
      input.onEvent({
        turnId,
        workspaceDir: registered.workspaceDir,
        event: {
          type: "turn.completed",
          baseSha,
          headSha: post.commitSha,
          changedFiles: post.changedFiles,
          assistantReply: res.assistantReply,
        },
      });
      return {
        turnId,
        baseSha,
        headSha: post.commitSha,
        changedFiles: post.changedFiles,
        assistantReply: res.assistantReply,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "LOCAL_TURN_FAILED";
      input.onEvent({
        turnId,
        workspaceDir: registered.workspaceDir,
        event: { type: "turn.failed", error: message },
      });
      throw error;
    } finally {
      activeTurns.delete(turnId);
    }
  }

  function cancelLocalTurn(turnId: string): boolean {
    const controller = activeTurns.get(turnId);
    if (!controller) return false;
    controller.abort();
    activeTurns.delete(turnId);
    return true;
  }

  async function readDiff(inputDir: string, baseSha: string, headSha: string) {
    const registered = await registerWorkspace(inputDir);
    return readTurnGitDiff(registered.workspaceDir, baseSha, headSha);
  }

  async function undoTurn(inputDir: string, baseSha: string, headSha: string, forceOverwritePaths: string[] = []) {
    const registered = await registerWorkspace(inputDir);
    return conflictSafeRevertTurn(registered.workspaceDir, baseSha, headSha, {
      forceOverwritePaths,
      commitMessage: "revert: desktop conflict-safe undo",
    });
  }

  async function exportWorkspace(
    inputDir: string,
    target: ExportChannelTarget,
    title?: string,
    orientation: "landscape" | "portrait" = "landscape",
  ) {
    const registered = await registerWorkspace(inputDir);
    const files = await collectStaticFiles(registered.workspaceDir);
    const exported = prepareChannelExport({
      target,
      title: title?.trim() || path.basename(registered.workspaceDir),
      files,
      orientation,
    });
    const zipEntries = Object.fromEntries(
      Object.entries(exported.files).map(([name, data]) => [name, [data, { mtime: new Date("2000-01-01T00:00:00Z") }]]),
    );
    const zipBytes = zipSync(zipEntries as Parameters<typeof zipSync>[0], { level: 6 });
    const exportDir = path.join(registered.workspaceDir, ".mixel", "exports");
    await mkdir(exportDir, { recursive: true });
    const outputPath = path.join(exportDir, exported.report.filename);
    await writeFile(outputPath, zipBytes);
    return {
      ok: exported.report.ok,
      outputPath,
      archiveBytes: zipBytes.byteLength,
      report: exported.report,
    };
  }

  const server = http.createServer(async (req, res) => {
    try {
      if (!verifyAuth(req)) {
        sendJson(res, 401, { error: { code: "DAEMON_UNAUTHORIZED", message: "Missing or invalid local daemon token" } });
        return;
      }
      const method = (req.method ?? "GET").toUpperCase();
      const url = new URL(req.url ?? "/", "http://127.0.0.1");

      if (method === "GET" && url.pathname === "/health") {
        const harnesses = await listHarnesses();
        sendJson(res, 200, {
          ok: true,
          workspaces: Array.from(allowedWorkspaces),
          previews: Array.from(previews.entries()).map(([dir, h]) => ({ workspaceDir: dir, url: h.url })),
          harnesses,
        });
        return;
      }

      if (method === "POST" && url.pathname === "/workspaces/open") {
        const body = await readJsonBody(req);
        if (typeof body.path !== "string") {
          sendJson(res, 400, { error: { code: "INVALID_WORKSPACE_PATH", message: "Workspace path is required" } });
          return;
        }
        const info = await registerWorkspace(body.path);
        sendJson(res, 200, { ok: true, ...info });
        return;
      }

      if (method === "POST" && url.pathname === "/workspaces/inspect") {
        const body = await readJsonBody(req);
        if (typeof body.path !== "string") {
          sendJson(res, 400, { error: { code: "INVALID_WORKSPACE_PATH", message: "Workspace path is required" } });
          return;
        }
        const inspected = await inspectWorkspace(body.path);
        sendJson(res, 200, { ok: true, ...inspected });
        return;
      }

      if (method === "POST" && url.pathname === "/workspaces/preview") {
        const body = await readJsonBody(req);
        if (typeof body.path !== "string") {
          sendJson(res, 400, { error: { code: "INVALID_WORKSPACE_PATH", message: "Workspace path is required" } });
          return;
        }
        const preview = await openPreview(body.path);
        sendJson(res, 200, { ok: true, ...preview });
        return;
      }

      if (method === "POST" && url.pathname === "/workspaces/tuning") {
        const body = await readJsonBody(req);
        if (typeof body.path !== "string" || !body.values || typeof body.values !== "object") {
          sendJson(res, 400, { error: { code: "INVALID_TUNING_PAYLOAD", message: "path and values required" } });
          return;
        }
        const saved = await saveTuning(body.path, body.values as Record<string, number | boolean | string>);
        sendJson(res, 200, saved);
        return;
      }

      if (method === "POST" && url.pathname === "/workspaces/diff") {
        const body = await readJsonBody(req);
        const dir = typeof body.path === "string" ? await validateDesktopWorkspaceDir(body.path) : "";
        if (!allowedWorkspaces.has(dir)) {
          sendJson(res, 403, { error: { code: "WORKSPACE_NOT_AUTHORIZED", message: "Open workspace explicitly first" } });
          return;
        }
        const diff = await readTurnGitDiff(dir, String(body.baseSha ?? ""), String(body.headSha ?? ""));
        sendJson(res, 200, { ok: true, ...diff });
        return;
      }

      if (method === "POST" && url.pathname === "/workspaces/undo") {
        const body = await readJsonBody(req);
        const dir = typeof body.path === "string" ? await validateDesktopWorkspaceDir(body.path) : "";
        if (!allowedWorkspaces.has(dir)) {
          sendJson(res, 403, { error: { code: "WORKSPACE_NOT_AUTHORIZED", message: "Open workspace explicitly first" } });
          return;
        }
        const forceOverwritePaths = Array.isArray(body.forceOverwritePaths)
          ? body.forceOverwritePaths.filter((p): p is string => typeof p === "string")
          : [];
        const result = await conflictSafeRevertTurn(dir, String(body.baseSha ?? ""), String(body.headSha ?? ""), {
          forceOverwritePaths,
          dryRun: body.dryRun === true,
          commitMessage: typeof body.commitMessage === "string" ? body.commitMessage : "revert: desktop conflict-safe undo",
        });
        const status = result.preservedConflictPaths.length > 0 ? 409 : 200;
        sendJson(res, status, { ok: status === 200, conflict: result.preservedConflictPaths.length > 0, ...result });
        return;
      }

      if (method === "POST" && url.pathname === "/workspaces/export") {
        const body = await readJsonBody(req);
        const dir = typeof body.path === "string" ? await validateDesktopWorkspaceDir(body.path) : "";
        if (!allowedWorkspaces.has(dir)) {
          sendJson(res, 403, { error: { code: "WORKSPACE_NOT_AUTHORIZED", message: "Open workspace explicitly first" } });
          return;
        }
        const target: ExportChannelTarget = isExportChannelTarget(body.target) ? body.target : "offline-zip";
        if (body.target !== undefined && !isExportChannelTarget(body.target)) {
          sendJson(res, 400, { error: { code: "INVALID_EXPORT_TARGET", message: `Supported: ${EXPORT_CHANNEL_TARGETS.join(", ")}` } });
          return;
        }
        const result = await exportWorkspace(
          dir,
          target,
          typeof body.title === "string" ? body.title : undefined,
          body.orientation === "portrait" ? "portrait" : "landscape",
        );
        sendJson(res, 200, result);
        return;
      }

      if (method === "GET" && url.pathname === "/room-lab/rooms") {
        sendJson(res, 200, { ok: true, rooms: roomLab.listRooms() });
        return;
      }

      if (method === "POST" && url.pathname === "/room-lab/inject-bot") {
        const body = await readJsonBody(req);
        const bot = roomLab.injectBot(typeof body.roomKey === "string" ? body.roomKey : "");
        sendJson(res, 200, { ok: Boolean(bot), bot, rooms: roomLab.listRooms() });
        return;
      }

      if (method === "POST" && url.pathname === "/room-lab/backfill") {
        const body = await readJsonBody(req);
        const added = roomLab.triggerBackfillNow(typeof body.roomKey === "string" ? body.roomKey : "");
        sendJson(res, 200, { ok: true, added, rooms: roomLab.listRooms() });
        return;
      }

      if (method === "POST" && url.pathname === "/room-lab/reset") {
        const body = await readJsonBody(req);
        const ok = roomLab.resetRoom(typeof body.roomKey === "string" ? body.roomKey : "");
        sendJson(res, 200, { ok, rooms: roomLab.listRooms() });
        return;
      }

      sendJson(res, 404, { error: { code: "NOT_FOUND", message: "Unknown daemon endpoint" } });
    } catch (error) {
      sendJson(res, 500, {
        error: {
          code: "DAEMON_ERROR",
          message: error instanceof Error ? error.message : "Local daemon error",
        },
      });
    }
  });

  server.on("upgrade", (req, socket) => {
    if (!roomLab.handleUpgrade(req, socket)) {
      socket.write("HTTP/1.1 404 Not Found\r\n\r\n");
      socket.destroy();
    }
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const addr = server.address();
  const port = typeof addr === "object" && addr ? addr.port : 0;

  return {
    url: `http://127.0.0.1:${port}`,
    port,
    token,
    listHarnesses,
    registerWorkspace,
    openPreview,
    inspectWorkspace,
    readWorkspaceFile,
    saveTuning,
    runLocalTurn,
    cancelLocalTurn,
    readTurnDiff: readDiff,
    undoTurn,
    exportWorkspace,
    roomLabList: () => roomLab.listRooms(),
    roomLabInjectBot: (roomKey: string) => roomLab.injectBot(roomKey),
    roomLabBackfillNow: (roomKey: string) => roomLab.triggerBackfillNow(roomKey),
    roomLabReset: (roomKey: string) => roomLab.resetRoom(roomKey),
    async close() {
      roomLab.closeAll();
      for (const ctrl of activeTurns.values()) {
        ctrl.abort();
      }
      activeTurns.clear();
      for (const handle of previews.values()) {
        await handle.close().catch(() => {});
      }
      previews.clear();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

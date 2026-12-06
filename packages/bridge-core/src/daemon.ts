import os from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import {
  createDefaultLocalHarnessDrivers,
  detectAllLocalHarnesses,
} from "./harness-drivers.js";
import { startLocalPreviewServer, type LocalPreviewHandle } from "./local-preview.js";
import type {
  BridgeDispatchPayload,
  BridgeHarnessId,
  BridgeLogEntry,
  BridgeOutgoingEvent,
  BridgeServerCommand,
  DetectedHarness,
  LocalHarnessDriver,
} from "./types.js";
import {
  bundleLocalPreviewHtml,
  commitLocalTurnCheckpoint,
  ensureLocalGitCheckpoint,
  prepareGuardedWorkspace,
  type GuardedWorkspace,
} from "./workspace-guard.js";

export interface MixelBridgeDaemonOptions {
  apiOrigin: string;
  bridgeToken: string;
  workspaceDir: string;
  preferredHarness?: BridgeHarnessId;
  enablePreview?: boolean;
  cliVersion?: string;
  env?: NodeJS.ProcessEnv;
  fetch?: typeof globalThis.fetch;
  drivers?: Map<BridgeHarnessId, LocalHarnessDriver>;
  heartbeatIntervalMs?: number;
  reconnectBaseMs?: number;
  onLog?: (entry: BridgeLogEntry) => void;
}

export interface BridgeRunSummary {
  reason: "stopped" | "revoked" | "once_completed";
  workspaceDir: string;
  localPreviewUrl: string | null;
  detectedHarnesses: DetectedHarness[];
  turnsHandled: number;
}

function normalizePlatform(raw: NodeJS.Platform): "win32" | "darwin" | "linux" | "other" {
  if (raw === "win32" || raw === "darwin" || raw === "linux") return raw;
  return "other";
}

function parseSseFrames(buffer: string): { frames: Array<{ event: string; data: string }>; remainder: string } {
  const frames: Array<{ event: string; data: string }> = [];
  let rest = buffer;
  let boundary: number;
  while ((boundary = rest.indexOf("\n\n")) >= 0) {
    const raw = rest.slice(0, boundary);
    rest = rest.slice(boundary + 2);
    let event = "message";
    const dataLines: string[] = [];
    for (const line of raw.split(/\r?\n/)) {
      if (line.startsWith("event:")) event = line.slice(6).trim();
      else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
    }
    if (dataLines.length > 0) {
      frames.push({ event, data: dataLines.join("\n") });
    }
  }
  return { frames, remainder: rest };
}

export class MixelBridgeDaemon {
  private readonly apiOrigin: string;
  private readonly fetcher: typeof globalThis.fetch;
  private readonly drivers: Map<BridgeHarnessId, LocalHarnessDriver>;
  private readonly env: NodeJS.ProcessEnv;
  private readonly heartbeatIntervalMs: number;
  private readonly reconnectBaseMs: number;
  private readonly activeTurns = new Map<string, AbortController>();
  private workspaceLock: Promise<void> = Promise.resolve();
  private workspace: GuardedWorkspace | null = null;
  private preview: LocalPreviewHandle | null = null;
  private detected: DetectedHarness[] = [];
  private turnsHandled = 0;

  constructor(private readonly options: MixelBridgeDaemonOptions) {
    this.apiOrigin = options.apiOrigin.replace(/\/+$/, "");
    this.fetcher = options.fetch ?? globalThis.fetch;
    this.drivers = options.drivers ?? createDefaultLocalHarnessDrivers();
    this.env = options.env ?? process.env;
    this.heartbeatIntervalMs = options.heartbeatIntervalMs ?? 20_000;
    this.reconnectBaseMs = options.reconnectBaseMs ?? 1_500;
  }

  private log(level: BridgeLogEntry["level"], message: string, detail?: Record<string, unknown>): void {
    this.options.onLog?.({ level, message, detail });
  }

  private authHeaders(extra?: Record<string, string>): Record<string, string> {
    return {
      authorization: `Bearer ${this.options.bridgeToken}`,
      ...(extra ?? {}),
    };
  }

  private async sendHeartbeat(signal?: AbortSignal): Promise<{ ok: boolean; status: number }> {
    const availableHarnesses = this.detected.filter((h) => h.available).map((h) => h.id);
    const defaultHarness =
      this.options.preferredHarness && availableHarnesses.includes(this.options.preferredHarness)
        ? this.options.preferredHarness
        : availableHarnesses[0] ?? "opencode";

    const res = await this.fetcher(`${this.apiOrigin}/api/studio/v2/bridge/heartbeat`, {
      method: "POST",
      headers: this.authHeaders({ "content-type": "application/json" }),
      body: JSON.stringify({
        hostname: os.hostname(),
        platform: normalizePlatform(process.platform),
        workspaceName: this.workspace?.name ?? "workspace",
        availableHarnesses,
        capabilities: {
          cliVersion: this.options.cliVersion ?? "0.1.0",
          ...(this.preview ? { localPreviewUrl: this.preview.url } : {}),
          defaultHarness,
          harnessDetails: this.detected.map((item) => ({
            id: item.id,
            label: item.label,
            available: item.available,
            ...(item.version ? { version: item.version } : {}),
          })),
        },
      }),
      signal,
    });
    return { ok: res.ok, status: res.status };
  }

  private async postTurnEvents(turnId: string, events: BridgeOutgoingEvent[]): Promise<void> {
    if (events.length === 0) return;
    await this.fetcher(`${this.apiOrigin}/api/studio/v2/bridge/turns/${encodeURIComponent(turnId)}/events`, {
      method: "POST",
      headers: this.authHeaders({ "content-type": "application/json" }),
      body: JSON.stringify({ events }),
    }).catch(() => {});
  }

  private async postTurnComplete(turnId: string, body: Record<string, unknown>): Promise<void> {
    await this.fetcher(`${this.apiOrigin}/api/studio/v2/bridge/turns/${encodeURIComponent(turnId)}/complete`, {
      method: "POST",
      headers: this.authHeaders({ "content-type": "application/json" }),
      body: JSON.stringify(body),
    }).catch(() => {});
  }

  private async executeDispatch(command: BridgeServerCommand): Promise<void> {
    const payload = command.payload as unknown as BridgeDispatchPayload;
    const turnId = payload.turnId || command.turnId || "";
    if (!turnId || !this.workspace) return;
    const workspaceRoot = this.workspace.rootDir;

    const controller = new AbortController();
    this.activeTurns.set(turnId, controller);

    const runWork = async () => {
      const startedAt = Date.now();
      const pendingEvents: BridgeOutgoingEvent[] = [];
      let flushTimer: ReturnType<typeof setTimeout> | null = null;
      const flush = async () => {
        if (flushTimer) {
          clearTimeout(flushTimer);
          flushTimer = null;
        }
        if (pendingEvents.length === 0) return;
        const batch = pendingEvents.splice(0, 40);
        await this.postTurnEvents(turnId, batch);
      };
      const queueEvent = (event: BridgeOutgoingEvent) => {
        pendingEvents.push(event);
        if (pendingEvents.length >= 6) {
          void flush();
        } else if (!flushTimer) {
          flushTimer = setTimeout(() => void flush(), 120);
        }
      };

      try {
        await ensureLocalGitCheckpoint(workspaceRoot, payload.seedHtml);

        const requestedHarness = payload.harness ?? this.options.preferredHarness ?? "opencode";
        const driver = this.drivers.get(requestedHarness);
        if (!driver) {
          throw new Error(`UNSUPPORTED_HARNESS:${requestedHarness}`);
        }

        this.log("info", `Running turn ${turnId} via ${driver.label}`, {
          turnId,
          harness: driver.id,
          projectId: payload.projectId,
        });

        const { assistantReply } = await driver.runTurn({
          workspaceDir: workspaceRoot,
          turnId,
          modelId: payload.modelId,
          instruction: payload.instruction,
          prompt: payload.prompt || payload.instruction,
          signal: controller.signal,
          env: this.env,
          onEvent: queueEvent,
        });

        await flush();

        const checkpoint = await commitLocalTurnCheckpoint(workspaceRoot, turnId, false);
        const bundle = await bundleLocalPreviewHtml(workspaceRoot);
        if (!bundle.ok || !bundle.html) {
          throw new Error(bundle.error || "LOCAL_BUILD_FAILED");
        }

        await this.postTurnComplete(turnId, {
          ok: true,
          assistantReply,
          changedFiles: checkpoint.changedFiles,
          resultCommitSha: checkpoint.commitSha,
          buildHtml: bundle.html,
          activeMs: Math.max(0, Date.now() - startedAt),
        });
        this.turnsHandled += 1;
        this.log("info", `Completed turn ${turnId}`, {
          turnId,
          changedFiles: checkpoint.changedFiles.length,
          commitSha: checkpoint.commitSha,
        });
      } catch (error) {
        await flush();
        const aborted =
          controller.signal.aborted ||
          (error instanceof Error && error.message === "BRIDGE_TURN_ABORTED");
        const rawMsg = error instanceof Error ? error.message : String(error ?? "Unknown error");
        const wip = await commitLocalTurnCheckpoint(workspaceRoot, turnId, true).catch(() => ({
          changedFiles: [] as string[],
          commitSha: null,
        }));
        const failureCode = aborted
          ? "USER_ABORTED"
          : rawMsg.startsWith("HARNESS_NOT_INSTALLED")
            ? "HARNESS_NOT_INSTALLED"
            : rawMsg === "MISSING_INDEX_HTML"
              ? "MISSING_INDEX_HTML"
              : "LOCAL_BRIDGE_TURN_FAILED";
        const failureMessage = aborted
          ? "已停止本机制作。"
          : rawMsg.startsWith("HARNESS_NOT_INSTALLED:")
            ? `本机未检测到 ${rawMsg.split(":")[1]} CLI，请安装并登录后重试。`
            : rawMsg === "MISSING_INDEX_HTML"
              ? "本机目录未找到 index.html 或 dist/index.html，无法生成预览。"
              : `本机执行失败：${rawMsg.slice(0, 240)}`;

        await this.postTurnComplete(turnId, {
          ok: false,
          aborted,
          failureCode,
          failureMessage,
          changedFiles: wip.changedFiles,
          resultCommitSha: wip.commitSha,
          activeMs: Math.max(0, Date.now() - startedAt),
        });
        this.log(aborted ? "info" : "error", `Turn ${turnId} ended (${failureCode})`, {
          turnId,
          failureCode,
        });
      } finally {
        if (flushTimer) clearTimeout(flushTimer);
        this.activeTurns.delete(turnId);
      }
    };

    // Serialize writes to the guarded workspace directory so concurrent dispatches never corrupt files.
    const nextLock = this.workspaceLock.then(runWork, runWork);
    this.workspaceLock = nextLock.catch(() => {});
    await nextLock;
  }

  private handleCommand(command: BridgeServerCommand): void {
    if (command.kind === "turn.cancel") {
      const turnId = String(command.payload.turnId ?? command.turnId ?? "");
      const active = turnId ? this.activeTurns.get(turnId) : undefined;
      if (active) {
        this.log("info", `Aborting active turn ${turnId}`, { turnId });
        active.abort();
      }
      return;
    }
    if (command.kind === "turn.dispatch") {
      void this.executeDispatch(command);
    }
  }

  async run(opts: { signal?: AbortSignal; once?: boolean } = {}): Promise<BridgeRunSummary> {
    this.workspace = await prepareGuardedWorkspace(this.options.workspaceDir, true);
    this.detected = await detectAllLocalHarnesses(this.drivers, this.env);

    if (this.options.enablePreview !== false) {
      this.preview = await startLocalPreviewServer(this.workspace.rootDir);
    }

    let reason: BridgeRunSummary["reason"] = "stopped";
    let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
    try {
      const beat = await this.sendHeartbeat(opts.signal);
      if (beat.status === 401 || beat.status === 403) {
        reason = "revoked";
        this.log("error", "Bridge token rejected or revoked by server", { status: beat.status });
        return {
          reason,
          workspaceDir: this.workspace.rootDir,
          localPreviewUrl: this.preview?.url ?? null,
          detectedHarnesses: this.detected,
          turnsHandled: this.turnsHandled,
        };
      }
      if (!beat.ok) {
        throw new Error(`BRIDGE_HEARTBEAT_FAILED:${beat.status}`);
      }

      this.log("info", "Connected Mixel Bridge to control plane", {
        workspaceDir: this.workspace.rootDir,
        localPreviewUrl: this.preview?.url ?? null,
        harnesses: this.detected.filter((h) => h.available).map((h) => h.id),
      });

      if (opts.once) {
        reason = "once_completed";
        return {
          reason,
          workspaceDir: this.workspace.rootDir,
          localPreviewUrl: this.preview?.url ?? null,
          detectedHarnesses: this.detected,
          turnsHandled: this.turnsHandled,
        };
      }

      heartbeatTimer = setInterval(() => {
        void this.sendHeartbeat(opts.signal).catch(() => {});
      }, this.heartbeatIntervalMs);
      heartbeatTimer.unref?.();

      let attempt = 0;
      while (!opts.signal?.aborted) {
        try {
          const res = await this.fetcher(`${this.apiOrigin}/api/studio/v2/bridge/stream`, {
            method: "GET",
            headers: this.authHeaders({ accept: "text/event-stream" }),
            signal: opts.signal,
          });
          if (res.status === 401 || res.status === 403) {
            reason = "revoked";
            this.log("error", "Bridge token revoked; stopping daemon", { status: res.status });
            break;
          }
          if (!res.ok || !res.body) {
            throw new Error(`BRIDGE_STREAM_HTTP_${res.status}`);
          }

          attempt = 0;
          const reader = res.body.getReader();
          const decoder = new TextDecoder("utf-8");
          let buffer = "";
          let revokedByServer = false;

          try {
            while (!opts.signal?.aborted) {
              const { done, value } = await reader.read();
              if (done) break;
              buffer += decoder.decode(value, { stream: true });
              const parsed = parseSseFrames(buffer);
              buffer = parsed.remainder;
              for (const frame of parsed.frames) {
                if (frame.event === "bridge.revoked") {
                  revokedByServer = true;
                  reason = "revoked";
                  break;
                }
                if (frame.event === "command") {
                  try {
                    const cmd = JSON.parse(frame.data) as BridgeServerCommand;
                    this.handleCommand(cmd);
                  } catch {
                    // Ignore malformed command frames.
                  }
                }
              }
              if (revokedByServer) break;
            }
          } finally {
            reader.releaseLock();
          }

          if (revokedByServer) break;
        } catch (error) {
          if (opts.signal?.aborted) break;
          attempt += 1;
          const backoffMs = Math.min(15_000, this.reconnectBaseMs * Math.pow(2, Math.min(attempt - 1, 4)));
          this.log("warn", "Bridge stream disconnected; reconnecting", {
            attempt,
            backoffMs,
            error: error instanceof Error ? error.message : String(error),
          });
          await delay(backoffMs, undefined, { signal: opts.signal }).catch(() => {});
        }
      }
    } finally {
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      for (const controller of this.activeTurns.values()) {
        controller.abort();
      }
      await this.workspaceLock.catch(() => {});
      if (this.preview) {
        await this.preview.close().catch(() => {});
        this.preview = null;
      }
    }

    return {
      reason,
      workspaceDir: this.workspace.rootDir,
      localPreviewUrl: null,
      detectedHarnesses: this.detected,
      turnsHandled: this.turnsHandled,
    };
  }
}

import type { ChildProcess } from "node:child_process";
import { markDeepSeekTime } from "./deepseek-timing.mjs";
import { createInterface } from "node:readline";
import type { Readable, Writable } from "node:stream";
import { ChatActivityPhase } from "../../shared/chat-activity.ts";
import { EngineFailureKind, StopReason } from "../../shared/engine-requests.ts";
import type { Usage } from "../../shared/event-log.ts";
import { PermissionDecision, PermissionMode } from "../../shared/permissions.ts";
import { stopChild } from "../process-tree.ts";
import type { openDeepSeekProvider } from "./deepseek-provider.ts";
import { DelegateEventType, EngineError, type DelegateRequest } from "./types.ts";

const ENGINE = "deepseek-harness";
export type DeepSeekProvider = ReturnType<typeof openDeepSeekProvider>;
interface Frame {
  kind?: string;
  id?: string;
  text?: unknown;
  name?: unknown;
  code?: unknown;
  reason?: unknown;
  message?: unknown;
  usage?: Record<string, number>;
  params?: Record<string, unknown>;
}
export type DeepSeekLaunch = (
  | { child: ChildProcess }
  | { output: Readable; errors: Readable; exited: Promise<number | null>; stop: () => Promise<void> }
) & {
  input: Writable;
  sandboxed: boolean;
  stop?: () => Promise<void>;
};
type Send = (frame: unknown) => void;
type Question = (params: Record<string, unknown>, signal: AbortSignal) => Promise<unknown>;

function deniedTarget(file: string, node: string) {
  const names = (path: string) => file.includes(path.replaceAll("\\", "/").toLowerCase());
  if (names(node) || /\/node\.exe\b/i.test(file)) return "pinned-node";
  if (names(process.execPath) || /\/electron\.exe\b/i.test(file)) return "electron";
  if (file.includes(".input-relay-")) return "input-relay";
  if (file.includes(".env-")) return "sandbox-environment";
  if (file.includes("helper.mjs")) return "sdk-helper";
  return /bash(\.exe)?[: '"\s]/i.test(file) ? "git-bash" : "unidentified";
}
function launchMessage(line: string, node: string) {
  if (/permission denied|access is denied|拒绝访问/i.test(line))
    return ` Windows denied access (${deniedTarget(line.replaceAll("\\", "/").toLowerCase(), node)}).`;
  if (/command not found|no such file|cannot find (the )?(file|module)/i.test(line))
    return " A runtime file could not be located.";
  return "";
}
async function answerApproval(
  request: DelegateRequest,
  id: string,
  params: Record<string, unknown>,
  signal: AbortSignal,
) {
  if (request.permissions?.mode === PermissionMode.ReadOnly) return { outcome: "rejected" };
  const { toolName, reason } = params;
  if (typeof toolName !== "string" || typeof reason !== "string" || !reason.trim() || !request.permissions)
    return { outcome: "rejected" };
  const answer = await request.permissions.ask(
    { tool: toolName, input: {}, toolUseId: id, reason, always: [] },
    signal,
  );
  const allowed = answer.decision === PermissionDecision.Allow || answer.decision === PermissionDecision.Always;
  return { outcome: allowed ? "allowed-once" : "rejected" };
}

/** Accumulates the session and usage even when a run stops between SDK frames. */
export class DeepSeekTurn {
  sessionId?: string;
  summary = "";
  turns = 0;
  readonly usage: Usage = {};
  readonly stages = new Set<string>();
  private readonly dialogs = new Map<string, AbortController>();
  private completed = false;
  private reason: unknown;
  error = "";
  private errorCode = "";

  stopReason(limited: boolean) {
    if (limited) return StopReason.MaxTurns;
    if (this.reason === "completed") return StopReason.Completed;
    return this.reason === "max-tokens" ? StopReason.Length : StopReason.Error;
  }
  failureText() {
    return this.error || this.summary || `DeepSeek turn ended: ${String(this.reason)}`;
  }
  checkExit(code: number | null, diagnostic: string) {
    if (!this.completed || code !== 0) {
      const message =
        this.error || `DeepSeek Harness exited before finishing (code ${code ?? "unknown"}).${diagnostic}`;
      throw new EngineError(
        EngineFailureKind.Other,
        ENGINE,
        `${message} Startup: ${[...this.stages].join(", ") || "before relay"}.`,
      );
    }
    if (this.errorCode === "AUTH")
      throw new EngineError(EngineFailureKind.Auth, ENGINE, this.error || "DeepSeek rejected this API key.");
  }
  closeDialogs() {
    for (const dialog of this.dialogs.values()) dialog.abort();
  }
  private stage(request: DelegateRequest, name: string) {
    if (this.stages.has(name)) return;
    this.stages.add(name);
    request.onEvent?.({ type: DelegateEventType.System, payload: { subtype: "deepseek_startup", stage: name } });
  }
  private count(tokens: Record<string, number> = {}) {
    for (const [wire, field] of [
      ["inputTokens", "input_tokens"],
      ["outputTokens", "output_tokens"],
      ["cacheReadTokens", "cache_read_tokens"],
      ["cacheWriteTokens", "cache_write_tokens"],
      ["reasoningTokens", "reasoning_tokens"],
    ] as const) {
      const n = tokens[wire];
      if (typeof n === "number" && Number.isSafeInteger(n) && n >= 0) this.usage[field] = (this.usage[field] ?? 0) + n;
    }
  }
  private async dialog(frame: Frame, ctx: TurnContext, send: Send) {
    if (!frame.id || !frame.params) return;
    const dialog = new AbortController();
    this.dialogs.set(frame.id, dialog);
    const signal = AbortSignal.any([ctx.signal, dialog.signal]);
    let value: unknown = frame.kind === "question" ? { cancelled: true } : { outcome: "rejected" };
    try {
      if (frame.kind === "approval") value = await answerApproval(ctx.request, frame.id, frame.params, signal);
      else if (ctx.onQuestion) value = await ctx.onQuestion(frame.params, signal);
    } finally {
      if (!signal.aborted) send({ kind: "reply", id: frame.id, value });
      this.dialogs.delete(frame.id);
    }
  }
  private forward(frame: Frame, ctx: TurnContext, send: Send) {
    if (!frame.id || !frame.params || typeof frame.params !== "object") return;
    if (frame.params.op === "open") this.stage(ctx.request, "provider-contacted");
    const reply = (value: unknown) => send({ kind: "reply", id: frame.id, value });
    void ctx.provider.handle(frame.params).then(reply, () => reply({ status: 502 }));
  }
  private showText(text: unknown, request: DelegateRequest) {
    if (typeof text !== "string") return;
    if (!this.summary && text) markDeepSeekTime("sdk-first-text");
    this.summary = text;
    request.onEvent?.({
      type: DelegateEventType.TextDelta,
      payload: { streamId: this.sessionId ?? ENGINE, delta: text, replace: true },
    });
  }
  read(line: string, ctx: TurnContext, send: Send) {
    let frame: Frame;
    try {
      frame = JSON.parse(line);
    } catch {
      return;
    }
    if (!frame || typeof frame !== "object") return;
    const redact = (message: unknown) =>
      String(message ?? "")
        .split(ctx.provider.token)
        .join("[redacted]")
        .split(ctx.key)
        .join("[redacted]")
        .slice(0, 1200);
    switch (frame.kind) {
      case "relay-ready":
      case "helper-started":
      case "sdk-initialized":
        markDeepSeekTime(frame.kind);
        this.stage(ctx.request, frame.kind);
        break;
      case "messages":
        this.forward(frame, ctx, send);
        break;
      case "session":
        markDeepSeekTime("session-admitted");
        if (typeof frame.id === "string") this.sessionId = frame.id;
        break;
      case "text":
        this.showText(frame.text, ctx.request);
        break;
      case "tool":
        ctx.request.onEvent?.({
          type: DelegateEventType.Activity,
          payload: {
            phase: ChatActivityPhase.Tool,
            engine: ENGINE,
            tool: String(frame.name),
            sessionId: this.sessionId,
          },
        });
        break;
      case "turn":
        this.turns++;
        if (frame.reason === "error") {
          this.error = redact(frame.message);
          this.errorCode = String(frame.code ?? "");
        }
        break;
      case "usage":
        this.count(frame.usage);
        break;
      case "withdraw":
        if (frame.id) this.dialogs.get(frame.id)?.abort();
        break;
      case "question":
      case "approval":
        void this.dialog(frame, ctx, send).catch(() => {});
        break;
      case "error":
        this.error = redact(frame.text);
        break;
      case "done":
        markDeepSeekTime("sdk-done");
        this.completed = true;
        this.summary = String(frame.text ?? "");
        this.reason = frame.reason;
        break;
    }
  }
}

interface TurnContext {
  request: DelegateRequest;
  signal: AbortSignal;
  onQuestion?: Question;
  provider: DeepSeekProvider;
  key: string;
  nodePath: string;
}

function connection(launch: DeepSeekLaunch) {
  if ("exited" in launch)
    return {
      output: launch.output,
      errors: launch.errors,
      exit: launch.exited,
      stopTree: launch.stop,
      running: () => true,
    };
  const { child } = launch;
  const exit = new Promise<number | null>((resolve, reject) => {
    child.once("close", resolve);
    child.once("error", reject);
  });
  return {
    output: child.stdout,
    errors: child.stderr,
    exit,
    stopTree: launch.stop ?? (() => stopChild(child)),
    running: () => child.exitCode === null && child.signalCode === null,
  };
}

export async function driveDeepSeekTurn(
  turn: DeepSeekTurn,
  launch: DeepSeekLaunch,
  ctx: TurnContext,
  startFrame: unknown,
) {
  const { input } = launch;
  const { output, errors, exit, stopTree, running } = connection(launch);
  void exit.catch(() => {});
  input.on("error", () => {});
  let diagnostic = "";
  errors?.on("data", (bytes) => {
    diagnostic = launchMessage(String(bytes), ctx.nodePath) || diagnostic;
  });
  const send = (frame: unknown) => {
    if (!input.destroyed && !input.writableEnded) input.write(`${JSON.stringify(frame)}\n`);
  };
  let timer: NodeJS.Timeout | undefined;
  const stop = () => {
    ctx.provider.abort();
    send({ kind: "stop" });
    timer ??= setTimeout(() => void stopTree(), 1500);
  };
  try {
    if (!launch.sandboxed && ctx.request.permissions?.mode !== PermissionMode.Bypass)
      throw new EngineError(EngineFailureKind.Unavailable, ENGINE, "DeepSeek's workspace sandbox is unavailable.");
    ctx.signal.addEventListener("abort", stop, { once: true });
    send(startFrame);
    if (ctx.signal.aborted) stop();
    if (!output) throw new Error("DeepSeek Helper stdout is unavailable.");
    for await (const line of createInterface({ input: output, crlfDelay: Infinity })) turn.read(line, ctx, send);
    const code = await exit;
    if (!ctx.signal.aborted) turn.checkExit(code, diagnostic);
  } finally {
    ctx.signal.removeEventListener("abort", stop);
    if (timer) clearTimeout(timer);
    turn.closeDialogs();
    if (running()) await stopTree();
    await exit.catch(() => {});
    input.destroy();
  }
}

import { execFile, spawn, type ChildProcess } from "node:child_process";
import { constants as fsConstants } from "node:fs";
import { access } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import type {
  BridgeHarnessId,
  BridgeOutgoingEvent,
  DetectedHarness,
  LocalHarnessDriver,
  LocalHarnessRunContext,
} from "./types.js";

const execFileAsync = promisify(execFile);

const STRIPPED_PLATFORM_ENV_KEYS = [
  "MIXEL_BRIDGE_TOKEN",
  "MIXEL_TOKEN",
  "NEWGAMES_TOKEN",
  "MCP_ACCESS_TOKEN",
  "API_ACCESS_TOKEN",
] as const;

/**
 * Strips Mixel platform/bridge tokens before spawning any local third-party CLI (Constitution C-08).
 */
export function sanitizedChildEnv(
  baseEnv: NodeJS.ProcessEnv,
  extra?: Record<string, string>,
): NodeJS.ProcessEnv {
  const next: NodeJS.ProcessEnv = { ...baseEnv, ...(extra ?? {}) };
  for (const key of STRIPPED_PLATFORM_ENV_KEYS) {
    delete next[key];
  }
  return next;
}

async function isExecutableFile(filePath: string): Promise<boolean> {
  try {
    await access(filePath, process.platform === "win32" ? fsConstants.F_OK : fsConstants.X_OK);
    return true;
  } catch {
    return false;
  }
}

export async function findExecutableOnPath(
  names: readonly string[],
  env: NodeJS.ProcessEnv,
  overrideVar?: string,
): Promise<string | null> {
  const explicit = overrideVar ? env[overrideVar]?.trim() : "";
  if (explicit && (await isExecutableFile(explicit))) {
    return explicit;
  }
  const pathEnv = env.PATH || env.Path || "";
  const dirs = pathEnv.split(path.delimiter).filter(Boolean);
  const exts =
    process.platform === "win32"
      ? (env.PATHEXT || ".EXE;.CMD;.BAT;.COM")
          .split(";")
          .map((e) => e.trim())
          .filter(Boolean)
      : [""];

  for (const dir of dirs) {
    for (const name of names) {
      for (const ext of exts) {
        const candidate = path.join(dir, ext && !name.toLowerCase().endsWith(ext.toLowerCase()) ? `${name}${ext}` : name);
        if (await isExecutableFile(candidate)) {
          return candidate;
        }
      }
    }
  }
  return null;
}

async function probeVersion(executable: string, env: NodeJS.ProcessEnv): Promise<string | undefined> {
  try {
    const isCmdShim = process.platform === "win32" && /\.(?:cmd|bat)$/i.test(executable);
    const { stdout } = isCmdShim
      ? await execFileAsync("cmd.exe", ["/c", executable, "--version"], {
          env: sanitizedChildEnv(env),
          timeout: 4_000,
          windowsHide: true,
        })
      : await execFileAsync(executable, ["--version"], {
          env: sanitizedChildEnv(env),
          timeout: 4_000,
          windowsHide: true,
        });
    const firstLine = String(stdout ?? "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find(Boolean);
    return firstLine?.slice(0, 64);
  } catch {
    return undefined;
  }
}

export function killProcessTree(child: ChildProcess): void {
  const pid = child.pid;
  if (!pid) return;
  try {
    if (process.platform === "win32") {
      spawn("taskkill", ["/pid", String(pid), "/T", "/F"], {
        stdio: "ignore",
        windowsHide: true,
      }).unref();
    } else {
      child.kill("SIGTERM");
      setTimeout(() => {
        try {
          if (!child.killed) child.kill("SIGKILL");
        } catch {
          // Already exited.
        }
      }, 1_500).unref();
    }
  } catch {
    // Ignore kill failures on already-exited processes.
  }
}

function spawnJsonlProcess(options: {
  executable: string;
  args: string[];
  cwd: string;
  env: NodeJS.ProcessEnv;
  signal: AbortSignal;
  onLine: (line: string) => void;
}): Promise<{ exitCode: number; stderr: string }> {
  return new Promise((resolve, reject) => {
    if (options.signal.aborted) {
      reject(new Error("BRIDGE_TURN_ABORTED"));
      return;
    }

    const isCmdShim = process.platform === "win32" && /\.(?:cmd|bat)$/i.test(options.executable);
    const child = isCmdShim
      ? spawn("cmd.exe", ["/c", options.executable, ...options.args], {
          cwd: options.cwd,
          env: options.env,
          stdio: ["ignore", "pipe", "pipe"],
          windowsHide: true,
        })
      : spawn(options.executable, options.args, {
          cwd: options.cwd,
          env: options.env,
          stdio: ["ignore", "pipe", "pipe"],
          windowsHide: true,
        });

    let stdoutBuf = "";
    let stderr = "";
    let settled = false;

    const onAbort = () => {
      killProcessTree(child);
      if (!settled) {
        settled = true;
        reject(new Error("BRIDGE_TURN_ABORTED"));
      }
    };
    options.signal.addEventListener("abort", onAbort, { once: true });

    child.stdout?.setEncoding("utf8");
    child.stdout?.on("data", (chunk: string) => {
      stdoutBuf += chunk;
      let idx: number;
      while ((idx = stdoutBuf.indexOf("\n")) >= 0) {
        const line = stdoutBuf.slice(0, idx).trim();
        stdoutBuf = stdoutBuf.slice(idx + 1);
        if (line) options.onLine(line);
      }
    });

    child.stderr?.setEncoding("utf8");
    child.stderr?.on("data", (chunk: string) => {
      if (stderr.length < 16_000) stderr += chunk;
    });

    child.once("error", (err) => {
      options.signal.removeEventListener("abort", onAbort);
      if (!settled) {
        settled = true;
        reject(err);
      }
    });

    child.once("close", (code) => {
      options.signal.removeEventListener("abort", onAbort);
      if (stdoutBuf.trim()) options.onLine(stdoutBuf.trim());
      if (!settled) {
        settled = true;
        resolve({ exitCode: code ?? 1, stderr });
      }
    });
  });
}

function parseOpenCodeJsonlLine(line: string, emit: (event: BridgeOutgoingEvent) => void, appendReply: (text: string) => void): void {
  try {
    const parsed = JSON.parse(line) as Record<string, unknown>;
    const type = String(parsed.type ?? "");
    const part = (parsed.part && typeof parsed.part === "object" ? parsed.part : parsed) as Record<string, unknown>;
    if (type === "text" || part.type === "text") {
      const text = typeof part.text === "string" ? part.text : typeof parsed.text === "string" ? parsed.text : "";
      if (text) {
        appendReply(text);
        emit({ type: "message.delta", text });
      }
      return;
    }
    if (type === "tool_use" || part.type === "tool" || type.includes("tool")) {
      const callId = String(part.callID ?? part.id ?? parsed.callId ?? `call_${Date.now()}`);
      const tool = String(part.tool ?? part.name ?? "tool");
      const state = (part.state && typeof part.state === "object" ? part.state : {}) as Record<string, unknown>;
      const status = String(state.status ?? part.status ?? "running");
      if (status === "completed" || status === "error") {
        emit({
          type: "tool.finished",
          callId,
          ok: status !== "error",
          summary: String(state.title ?? state.output ?? tool).slice(0, 240),
        });
      } else {
        emit({
          type: "tool.started",
          callId,
          tool,
          title: String(state.title ?? tool).slice(0, 200),
        });
      }
    }
  } catch {
    if (line.length > 0 && !line.startsWith("{")) {
      appendReply(`${line}\n`);
      emit({ type: "message.delta", text: `${line}\n` });
    }
  }
}

function parseCodexJsonlLine(line: string, emit: (event: BridgeOutgoingEvent) => void, appendReply: (text: string) => void): void {
  try {
    const parsed = JSON.parse(line) as Record<string, unknown>;
    const type = String(parsed.type ?? "");
    const item = (parsed.item && typeof parsed.item === "object" ? parsed.item : null) as Record<string, unknown> | null;
    if (type === "item.started" && item) {
      const itemType = String(item.type ?? "tool");
      if (itemType === "command_execution" || itemType === "mcp_tool_call" || itemType === "file_change") {
        emit({
          type: "tool.started",
          callId: String(item.id ?? `codex_${Date.now()}`),
          tool: itemType,
          title: String(item.command ?? item.tool ?? itemType).slice(0, 200),
        });
      }
      return;
    }
    if (type === "item.completed" && item) {
      const itemType = String(item.type ?? "");
      if (itemType === "agent_message" && typeof item.text === "string" && item.text.trim()) {
        const text = `${item.text.trim()}\n\n`;
        appendReply(text);
        emit({ type: "message.delta", text });
      } else if (itemType === "command_execution" || itemType === "mcp_tool_call" || itemType === "file_change") {
        emit({
          type: "tool.finished",
          callId: String(item.id ?? `codex_${Date.now()}`),
          ok: item.status !== "failed" && (item.exit_code == null || Number(item.exit_code) === 0),
          summary: String(item.command ?? item.tool ?? itemType).slice(0, 240),
        });
      }
    }
  } catch {
    // Ignore non-JSON log lines from Codex CLI.
  }
}

function parseClaudeStreamLine(line: string, emit: (event: BridgeOutgoingEvent) => void, appendReply: (text: string) => void): void {
  try {
    const parsed = JSON.parse(line) as Record<string, unknown>;
    const type = String(parsed.type ?? "");
    if (type === "assistant" && parsed.message && typeof parsed.message === "object") {
      const msg = parsed.message as { content?: Array<Record<string, unknown>> };
      for (const block of msg.content ?? []) {
        if (block.type === "text" && typeof block.text === "string" && block.text) {
          appendReply(block.text);
          emit({ type: "message.delta", text: block.text });
        } else if (block.type === "tool_use") {
          emit({
            type: "tool.started",
            callId: String(block.id ?? `claude_${Date.now()}`),
            tool: String(block.name ?? "tool"),
            title: String(block.name ?? "tool"),
          });
        }
      }
      return;
    }
    if (type === "user" && parsed.message && typeof parsed.message === "object") {
      const msg = parsed.message as { content?: Array<Record<string, unknown>> };
      for (const block of msg.content ?? []) {
        if (block.type === "tool_result") {
          emit({
            type: "tool.finished",
            callId: String(block.tool_use_id ?? `claude_${Date.now()}`),
            ok: block.is_error !== true,
            summary: typeof block.content === "string" ? block.content.slice(0, 200) : "done",
          });
        }
      }
      return;
    }
    if (type === "result" && typeof parsed.result === "string" && parsed.result.trim()) {
      appendReply(parsed.result);
    }
  } catch {
    // Ignore non-JSON lines.
  }
}

export class OpenCodeLocalDriver implements LocalHarnessDriver {
  readonly id = "opencode" as const;
  readonly label = "OpenCode";

  async detect(env: NodeJS.ProcessEnv): Promise<DetectedHarness> {
    const executable = await findExecutableOnPath(["opencode"], env, "MIXEL_OPENCODE_BIN");
    if (!executable) return { id: this.id, label: this.label, available: false };
    const version = await probeVersion(executable, env);
    return { id: this.id, label: this.label, available: true, executable, version };
  }

  async runTurn(ctx: LocalHarnessRunContext): Promise<{ assistantReply: string }> {
    const detected = await this.detect(ctx.env);
    if (!detected.available || !detected.executable) {
      throw new Error("HARNESS_NOT_INSTALLED:opencode");
    }
    let reply = "";
    const args = ["run", "--format", "json", ctx.prompt];
    const res = await spawnJsonlProcess({
      executable: detected.executable,
      args,
      cwd: ctx.workspaceDir,
      env: sanitizedChildEnv(ctx.env),
      signal: ctx.signal,
      onLine: (line) => parseOpenCodeJsonlLine(line, ctx.onEvent, (chunk) => { reply += chunk; }),
    });
    if (res.exitCode !== 0) {
      throw new Error(`HARNESS_EXIT_${res.exitCode}:${res.stderr.slice(0, 240)}`);
    }
    return { assistantReply: reply.trim() };
  }
}

export class CodexLocalDriver implements LocalHarnessDriver {
  readonly id = "codex" as const;
  readonly label = "Codex CLI";

  async detect(env: NodeJS.ProcessEnv): Promise<DetectedHarness> {
    const executable = await findExecutableOnPath(["codex"], env, "MIXEL_CODEX_BIN");
    if (!executable) return { id: this.id, label: this.label, available: false };
    const version = await probeVersion(executable, env);
    return { id: this.id, label: this.label, available: true, executable, version };
  }

  async runTurn(ctx: LocalHarnessRunContext): Promise<{ assistantReply: string }> {
    const detected = await this.detect(ctx.env);
    if (!detected.available || !detected.executable) {
      throw new Error("HARNESS_NOT_INSTALLED:codex");
    }
    let reply = "";
    const args = [
      "exec",
      "--json",
      "--sandbox",
      "workspace-write",
      "--skip-git-repo-check",
      "--cd",
      ctx.workspaceDir,
      ctx.prompt,
    ];
    const res = await spawnJsonlProcess({
      executable: detected.executable,
      args,
      cwd: ctx.workspaceDir,
      env: sanitizedChildEnv(ctx.env),
      signal: ctx.signal,
      onLine: (line) => parseCodexJsonlLine(line, ctx.onEvent, (chunk) => { reply += chunk; }),
    });
    if (res.exitCode !== 0) {
      throw new Error(`HARNESS_EXIT_${res.exitCode}:${res.stderr.slice(0, 240)}`);
    }
    return { assistantReply: reply.trim() };
  }
}

export class ClaudeLocalDriver implements LocalHarnessDriver {
  readonly id = "claude" as const;
  readonly label = "Claude Code";

  async detect(env: NodeJS.ProcessEnv): Promise<DetectedHarness> {
    const executable = await findExecutableOnPath(["claude"], env, "MIXEL_CLAUDE_BIN");
    if (!executable) return { id: this.id, label: this.label, available: false };
    const version = await probeVersion(executable, env);
    return { id: this.id, label: this.label, available: true, executable, version };
  }

  async runTurn(ctx: LocalHarnessRunContext): Promise<{ assistantReply: string }> {
    const detected = await this.detect(ctx.env);
    if (!detected.available || !detected.executable) {
      throw new Error("HARNESS_NOT_INSTALLED:claude");
    }
    let reply = "";
    const args = [
      "-p",
      ctx.prompt,
      "--permission-mode",
      "acceptEdits",
      "--output-format",
      "stream-json",
      "--verbose",
    ];
    const res = await spawnJsonlProcess({
      executable: detected.executable,
      args,
      cwd: ctx.workspaceDir,
      // Explicitly identify Mixel Bridge entrypoint & disable claude.ai Artifact tool noise.
      env: sanitizedChildEnv(ctx.env, {
        CLAUDE_CODE_ENTRYPOINT: "mixel-bridge",
        CLAUDE_CODE_DISABLE_ARTIFACT: "1",
      }),
      signal: ctx.signal,
      onLine: (line) => parseClaudeStreamLine(line, ctx.onEvent, (chunk) => { reply += chunk; }),
    });
    if (res.exitCode !== 0) {
      throw new Error(`HARNESS_EXIT_${res.exitCode}:${res.stderr.slice(0, 240)}`);
    }
    return { assistantReply: reply.trim() };
  }
}

export class DshLocalDriver implements LocalHarnessDriver {
  readonly id = "dsh" as const;
  readonly label = "DeepSeek Harness";

  async detect(env: NodeJS.ProcessEnv): Promise<DetectedHarness> {
    const executable = await findExecutableOnPath(["dsh", "deepseek-harness"], env, "MIXEL_DSH_BIN");
    if (!executable) return { id: this.id, label: this.label, available: false };
    const version = await probeVersion(executable, env);
    return { id: this.id, label: this.label, available: true, executable, version };
  }

  async runTurn(ctx: LocalHarnessRunContext): Promise<{ assistantReply: string }> {
    const detected = await this.detect(ctx.env);
    if (!detected.available || !detected.executable) {
      throw new Error("HARNESS_NOT_INSTALLED:dsh");
    }
    let reply = "";
    const extraArgs = (ctx.env.MIXEL_DSH_ARGS ?? "")
      .split(/\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const args = extraArgs.length > 0 ? [...extraArgs, ctx.prompt] : ["run", "--json", ctx.prompt];
    const res = await spawnJsonlProcess({
      executable: detected.executable,
      args,
      cwd: ctx.workspaceDir,
      env: sanitizedChildEnv(ctx.env),
      signal: ctx.signal,
      onLine: (line) => parseOpenCodeJsonlLine(line, ctx.onEvent, (chunk) => { reply += chunk; }),
    });
    if (res.exitCode !== 0) {
      throw new Error(`HARNESS_EXIT_${res.exitCode}:${res.stderr.slice(0, 240)}`);
    }
    return { assistantReply: reply.trim() };
  }
}

export function createDefaultLocalHarnessDrivers(): Map<BridgeHarnessId, LocalHarnessDriver> {
  const list: LocalHarnessDriver[] = [
    new OpenCodeLocalDriver(),
    new CodexLocalDriver(),
    new ClaudeLocalDriver(),
    new DshLocalDriver(),
  ];
  return new Map(list.map((driver) => [driver.id, driver]));
}

export async function detectAllLocalHarnesses(
  drivers: Map<BridgeHarnessId, LocalHarnessDriver>,
  env: NodeJS.ProcessEnv,
): Promise<DetectedHarness[]> {
  return Promise.all(Array.from(drivers.values()).map((driver) => driver.detect(env)));
}

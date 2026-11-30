import { prepareAssistant } from "./deepseek-standby.ts";
import { markDeepSeekTime } from "./deepseek-timing.mjs";
import { execFile, spawn } from "node:child_process";
import { childEnv, windowsBaseEnv } from "../child-env.ts";
import { createHash } from "node:crypto";
import { access, mkdir, readFile, realpath } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { EngineKind, EngineStatusCode } from "../../shared/engine-descriptor.ts";
import { EngineFailureKind, StopReason } from "../../shared/engine-requests.ts";
import { PermissionMode } from "../../shared/permissions.ts";
import { t } from "../../shared/i18n.ts";
import { ProcessSandbox, shellQuote } from "../spawn.ts";
import { mixedPath } from "../windows-sandbox.ts";
import { interruption, partialDelegateResult } from "./common.ts";
import { DeepSeekTurn, driveDeepSeekTurn, type DeepSeekProvider } from "./deepseek-turn.ts";
import { openDeepSeekProvider, requestDeepSeekPlan } from "./deepseek-provider.ts";
import { openWarmDeepSeekWorker, selectedDeepSeekHome } from "./deepseek-warm-client.ts";
import { pending, WarmDeepSeekSelection } from "./deepseek-warm-selection.ts";
import { startDeepSeekSandboxWorker, type DeepSeekSandboxTask } from "./deepseek-sandbox-client.ts";
import { openDeepSeekTaskHome, prepareDeepSeekVaultRoot } from "./deepseek-session-vault.mjs";
import { assertDeepSeekTaskPaths } from "./deepseek-task-paths.ts";
import { genexMarked, textsAsSent } from "./genex-mark-prompts.ts";
import { answerBridgeCall, bridgeTools, StudioBridge } from "./studio-bridge.ts";
import {
  DelegateEventType,
  EngineError,
  type CompleteRequest,
  type DelegateRequest,
  type DelegateResult,
  type Engine,
  type EngineModel,
  type EngineStatus,
} from "./types.ts";

export const DEEPSEEK_HARNESS_VERSION = "0.2.3-alpha.2";
const FLASH = "deepseek-flash";
const PRO = "deepseek-v4-pro";
const runFile = promisify(execFile);
export const deepSeekAccountScope = (value: string) => createHash("sha256").update(value).digest("hex").slice(0, 24);

interface Options {
  engineHome: string;
  /** Game-specific instructions for hosted turns created outside the delegation service. */
  gameGuidance?: (request: DelegateRequest) => DelegateRequest;
  protectedPaths: string[];
  nodePath: string;
  sdkEntry: string;
  helperPath: string;
  /** Absolute worker entry from Studio's own build. */
  sandboxWorker?: string;
  apiKey: () => string | null | Promise<string | null>;
  dataRoot?: string;
  /** A Windows desktop profile's directory in Studio's host-owned transient task area. */
  taskHomesRoot?: string;
  model?: string;
  onQuestion?: (params: Record<string, unknown>, signal: AbortSignal) => Promise<unknown>;
  /** Host-only test transport for replaying provider responses through the real SDK and CLI. */
  providerFetch?: typeof fetch;
  verifyRuntime?: () => Promise<unknown>;
  onStatusChanged?: () => void;
}

type TaskContext = Pick<DelegateRequest, "cwd" | "resume" | "extraReads" | "denyReads"> & {
  permissions?: Pick<NonNullable<DelegateRequest["permissions"]>, "mode" | "protectWrites">;
};
type SelectedWorker = ReturnType<typeof selectedDeepSeekHome>;
type WarmTurn = ReturnType<SelectedWorker["claim"]>;
type ClosedTurn = NonNullable<Parameters<typeof openDeepSeekTaskHome>[0]["preceding"]>;
const assistantKey = (model: string, effort: string | undefined, resume?: string) =>
  JSON.stringify([model, effort, resume]);
const selectionId = (chat: string, cwd: string, mode: string) =>
  JSON.stringify([chat, path.resolve(cwd).toLowerCase(), mode]);

function deepSeekAccess(request: TaskContext) {
  if (request.permissions?.mode === PermissionMode.ReadOnly) return "read-only";
  if (request.permissions?.mode === PermissionMode.Bypass) return "danger-full-access";
  return "workspace-write";
}

function runtimeVersionOk(version: string) {
  const [major, minor, patch] = version.trim().replace(/^v/, "").split(".").map(Number);
  return (
    (major === 24 && (minor > 22 || (minor === 22 && patch >= 3))) ||
    (major === 26 && (minor > 13 || (minor === 13 && patch >= 1))) ||
    major > 26
  );
}

function inDirectory(parent: string, child: string) {
  const rel = path.relative(parent, child);
  return !rel || (!path.isAbsolute(rel) && !rel.startsWith(`..${path.sep}`) && rel !== "..");
}

export class DeepSeekHarnessEngine implements Engine {
  readonly id = "deepseek-harness";
  readonly label = "DeepSeek Harness";
  readonly kind = EngineKind.Delegated;
  readonly supportsSessions = true;
  readonly permissionPrompts = true;
  readonly #options: Options;
  readonly #active = new Set<{ stop(): void; closed: Promise<void> }>();
  readonly #warm = new WarmDeepSeekSelection<SelectedWorker>();
  #version: string | undefined;
  #checking?: Promise<void>;
  #verified?: boolean;

  constructor(options: Options) {
    this.#options = options;
  }

  #checkRuntime() {
    if (!this.#options.verifyRuntime) return;
    this.#checking ??= this.#options.verifyRuntime().then(
      () => {
        this.#verified = true;
        this.#options.onStatusChanged?.();
      },
      () => {
        this.#verified = false;
        this.#options.onStatusChanged?.();
      },
    );
    return this.#checking;
  }

  async sessionScope(): Promise<string | null> {
    const key = (await this.#options.apiKey())?.trim();
    return key
      ? `dsh/${DEEPSEEK_HARNESS_VERSION}/${deepSeekAccountScope(`${path.resolve(this.#options.engineHome)}\0${key}`)}`
      : null;
  }

  async status(): Promise<EngineStatus> {
    const { nodePath, helperPath, sdkEntry } = this.#options;
    const manifest = path.join(path.dirname(sdkEntry), "versions.json");
    try {
      for (const file of [nodePath, helperPath, sdkEntry, manifest]) {
        if (!path.isAbsolute(file)) throw new Error("Missing runtime");
        await access(file);
      }
    } catch {
      return {
        code: EngineStatusCode.NotInstalled,
        detail: t("DeepSeek Harness runtime is missing."),
        remedy: t("Install the Windows build that includes DeepSeek Harness."),
      };
    }
    try {
      const stamp = JSON.parse(await readFile(manifest, "utf8"));
      if (stamp.harness !== DEEPSEEK_HARNESS_VERSION || stamp.sdk !== DEEPSEEK_HARNESS_VERSION)
        throw new Error("Incompatible SDK");
    } catch {
      return {
        code: EngineStatusCode.Error,
        detail: t("DeepSeek SDK and CLI must both be version {version}.", { version: DEEPSEEK_HARNESS_VERSION }),
      };
    }
    if (!(await this.#options.apiKey())?.trim())
      return {
        code: EngineStatusCode.NeedsLogin,
        detail: t("Connect a DeepSeek API key."),
        remedy: t("Add your DeepSeek API key in Studio Settings."),
      };
    if (this.#checkRuntime()) {
      if (this.#verified === undefined)
        return { code: EngineStatusCode.NotRunning, detail: t("Checking the DeepSeek runtime for this Studio build…") };
      if (!this.#verified)
        return {
          code: EngineStatusCode.Error,
          detail: t("The cached DeepSeek runtime does not match this Studio build."),
        };
    }
    try {
      this.#version ??= (
        await runFile(nodePath, ["--version"], { env: {}, windowsHide: true, timeout: 5000 })
      ).stdout.trim();
      if (!runtimeVersionOk(this.#version)) throw new Error("Incompatible Node");
    } catch {
      return { code: EngineStatusCode.Error, detail: t("The DeepSeek runtime needs Node ^24.22.3 or >=26.13.1.") };
    }
    return {
      code: EngineStatusCode.Ready,
      detail: t("DeepSeek Harness {version} · personal API key configured", { version: DEEPSEEK_HARNESS_VERSION }),
    };
  }

  async defaultModel() {
    return this.#options.model ?? FLASH;
  }
  async models(): Promise<EngineModel[]> {
    return [FLASH, PRO].map((id) => ({
      id,
      label: id === FLASH ? "DeepSeek-V4.1-Flash" : "DeepSeek-V4-Pro",
      contextWindow: 1_048_576,
      maxTokens: 256_000,
      supportsTools: true,
      supportsVision: false,
      supportsThinking: true,
    }));
  }

  async plan(request: CompleteRequest) {
    const model = request.model || (await this.defaultModel());
    if (!(await this.models()).some((entry) => entry.id === model) && model !== this.#options.model)
      throw new Error("Unknown DeepSeek model.");
    return requestDeepSeekPlan(request, model, await this.#connectedKey(), this.#options.providerFetch);
  }
  get hasWarmSandbox() {
    return this.#warm.selected;
  }

  selectGame(chat?: string, cwd?: string, mode?: PermissionMode, replace = false) {
    const entry = this.#options.sandboxWorker;
    if (!entry || process.platform !== "win32" || !chat || !cwd || !mode || mode === PermissionMode.Bypass)
      return this.#warm.select(null);
    const id = selectionId(chat, cwd, mode);
    return this.#warm.select(
      id,
      async (signal) => {
        markDeepSeekTime("project-prewarm-requested");
        signal.throwIfAborted();
        const key = (await this.#options.apiKey())?.trim();
        if (!key) throw new Error("DeepSeek is not connected.");
        const { task, taskHome } = await this.#prepareTask({ cwd, permissions: { mode, protectWrites: [] } }, key);
        // Prepare only private directories while verification runs. Windows receives the runtime paths after it passes.
        try {
          const verifiedKey = await this.#connectedKey();
          signal.throwIfAborted();
          if (key !== verifiedKey) throw new Error("The DeepSeek account changed.");
          const runtimeDirs = [
            ...new Set(
              [task.nodePath, task.helperPath, this.#options.sdkEntry].map((f) => path.dirname(path.resolve(f))),
            ),
          ];
          await mkdir(path.join(task.home, "turns"));
          const connection = openWarmDeepSeekWorker(entry, {
            ...task,
            readableRoots: runtimeDirs,
            denyWrite: runtimeDirs,
          });
          return selectedDeepSeekHome(connection, task.home, deepSeekAccountScope(key), taskHome.clean);
        } catch (error) {
          await taskHome.clean();
          throw error;
        }
      },
      replace,
    );
  }

  async dispose() {
    const runs = [...this.#active];
    for (const run of runs) run.stop();
    await Promise.all(runs.map((run) => run.closed));
    await this.#warm.select(null);
  }

  async delegate(request: DelegateRequest): Promise<DelegateResult> {
    if (this.#options.gameGuidance) request = this.#options.gameGuidance(request);
    const stopped = new AbortController();
    let finish!: () => void;
    const closed = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const run = { stop: () => stopped.abort(), closed };
    this.#active.add(run);
    const signal = AbortSignal.any([
      stopped.signal,
      ...(request.signal ? [request.signal] : []),
      ...(request.timeoutMs ? [AbortSignal.timeout(request.timeoutMs)] : []),
    ]);
    try {
      return await this.#run(request, signal, () => !!request.signal?.aborted || stopped.signal.aborted);
    } finally {
      this.#active.delete(run);
      finish();
    }
  }

  async #prepareTask(request: TaskContext, key: string, selectedRoot?: string, stage = "turn", preceding?: ClosedTurn) {
    const options = this.#options;
    const cwd = await realpath(request.cwd);
    const resources = [options.nodePath, options.sdkEntry, options.helperPath].map((file) =>
      path.dirname(path.resolve(file)),
    );
    const forbidden = [...options.protectedPaths, ...(request.denyReads ?? [])];
    const sessionRoot = path.resolve(options.engineHome);
    if ([...forbidden, sessionRoot, ...resources].some((dir) => inDirectory(cwd, dir) || inDirectory(dir, cwd)))
      throw new EngineError(
        EngineFailureKind.Unavailable,
        this.id,
        "Choose a game folder separate from Studio's runtime and credentials.",
      );
    const identity = process.platform === "win32" ? cwd.toLowerCase() : cwd;
    const liveRoot =
      options.taskHomesRoot ?? path.join(options.dataRoot ?? path.dirname(sessionRoot), "dsh-task-homes");
    const access = deepSeekAccess(request);
    const readable = [...new Set([...resources, ...(request.extraReads ?? [])])];
    const denyWrite = [...resources, ...(request.permissions?.protectWrites ?? [])];
    assertDeepSeekTaskPaths({
      cwd,
      liveRoot,
      privateArea: options.taskHomesRoot ? path.dirname(liveRoot) : liveRoot,
      readable,
      protectedPaths: [...forbidden, sessionRoot, ...denyWrite],
    });
    await prepareDeepSeekVaultRoot(sessionRoot);
    markDeepSeekTime(stage + "-home-start");
    const taskHome = await openDeepSeekTaskHome({
      projectVault: path.join(sessionRoot, deepSeekAccountScope(key), deepSeekAccountScope(identity)),
      liveRoot: selectedRoot ?? liveRoot,
      cwd,
      resume: request.resume,
      decoderNode: options.nodePath,
      preceding,
    });
    markDeepSeekTime(stage + "-home-ready");
    const home = taskHome.home;
    const task: DeepSeekSandboxTask = {
      cwd,
      access,
      home,
      nodePath: options.nodePath,
      helperPath: options.helperPath,
      dataRoot: options.dataRoot,
      readableRoots: access === "read-only" ? [...readable, cwd] : readable,
      secretPaths: [...forbidden, sessionRoot],
      denyWrite: access === "read-only" ? [...denyWrite, cwd] : denyWrite,
    };
    return { task, taskHome };
  }

  async #requestedModel(request: DelegateRequest) {
    if (
      request.readOnly ||
      request.reviewer ||
      request.worker ||
      request.leadAsks ||
      request.director ||
      request.compact ||
      request.permissions?.mode === PermissionMode.Plan
    )
      throw new EngineError(
        EngineFailureKind.Unavailable,
        this.id,
        "DeepSeek Harness is available for direct game-editing sessions only.",
      );
    const options = this.#options;
    const model = request.model || (await this.defaultModel());
    if (model !== FLASH && model !== PRO && model !== options.model)
      throw new EngineError(
        EngineFailureKind.Unavailable,
        this.id,
        "This model is not configured for DeepSeek Harness.",
      );
    if (request.images?.length)
      throw new EngineError(
        EngineFailureKind.Unavailable,
        this.id,
        "This DeepSeek desktop connection accepts text and project files.",
      );
    return model;
  }

  async #connectedKey() {
    await this.#checkRuntime();
    const status = await this.status();
    if (status.code !== EngineStatusCode.Ready)
      throw new EngineError(
        status.code === EngineStatusCode.NeedsLogin ? EngineFailureKind.Auth : EngineFailureKind.Unavailable,
        this.id,
        status.detail,
      );
    const key = (await this.#options.apiKey())?.trim();
    if (!key) throw new EngineError(EngineFailureKind.Auth, this.id, "The DeepSeek API key was removed.");
    return key;
  }

  async #lease(request: DelegateRequest, key: string): Promise<WarmTurn | undefined> {
    const chat = request.permissions?.sandboxChat;
    if (!chat) return;
    const mode = request.permissions?.mode ?? PermissionMode.Auto;
    const id = selectionId(chat, request.cwd, mode);
    const candidate = this.#warm.get(id);
    if (!candidate) return;
    const worker = await candidate.catch(() => undefined);
    if (!worker || this.#warm.get(id) !== candidate) return;
    const signature = JSON.stringify([
      request.extraReads ?? [],
      request.denyReads ?? [],
      request.permissions?.protectWrites ?? [],
    ]);
    if (worker.account === deepSeekAccountScope(key) && worker.accepts(signature)) return worker.claim(signature);
    await this.selectGame(chat, request.cwd, mode, true);
    const next = this.#warm.get(id);
    const replacement = await next;
    if (next && this.#warm.get(id) === next && replacement?.account === deepSeekAccountScope(key))
      return replacement.claim(signature);
  }

  async #startTask(task: DeepSeekSandboxTask, signal: AbortSignal, lease?: WarmTurn) {
    if (lease) {
      const worker = await lease.connection;
      markDeepSeekTime("selected-worker");
      return { launch: await worker.launch(task, signal), dispose: undefined };
    }
    if (task.access === "danger-full-access") {
      signal.throwIfAborted();
      const child = spawn(task.nodePath, [task.helperPath], {
        cwd: task.cwd,
        windowsHide: true,
        stdio: ["pipe", "pipe", "pipe"],
        env: {
          ...childEnv(process.env, { base: "sandbox" }),
          ...windowsBaseEnv(process.env),
          PATH: process.env.PATH,
          HOME: task.home,
          USERPROFILE: task.home,
          TEMP: path.join(task.home, "scratch"),
          TMP: path.join(task.home, "scratch"),
        },
      });
      return { launch: { child, input: child.stdin, sandboxed: false }, dispose: undefined };
    }
    if (this.#options.sandboxWorker && process.platform === "win32") {
      const launch = await startDeepSeekSandboxWorker(this.#options.sandboxWorker, task, signal);
      return { launch, dispose: undefined };
    }
    const { cwd, home, nodePath, helperPath } = task;
    const writableRoots = task.access === "read-only" ? [home] : [cwd, home];
    const sandbox = await ProcessSandbox.create({
      ...task,
      trustedRelayNode: nodePath,
      writableRoots,
      scratchDir: path.join(home, "scratch"),
    });
    try {
      const helper = [nodePath, helperPath].map((file) => shellQuote(mixedPath(file))).join(" ");
      const launch = await sandbox.spawnLongLived({
        command: `printf '%s\\n' '{"kind":"relay-ready"}'; exec ${helper}`,
        cwd,
        liveInput: true,
        label: "deepseek-harness",
        policy: {
          allowedDomains: [],
          allowLocalBinding: process.platform !== "win32",
          allowRead: task.readableRoots,
          allowWrite: writableRoots,
        },
      });
      return { launch, dispose: () => sandbox.dispose() };
    } catch (error) {
      await sandbox.dispose();
      throw error;
    }
  }

  async #turnHome(request: DelegateRequest, key: string, model: string, signal: AbortSignal) {
    const lease = await this.#lease(request, key);
    try {
      const prepared = await lease?.standby.take(assistantKey(model, request.effort, request.resume), signal);
      if (signal.aborted && prepared) await prepared.close();
      signal.throwIfAborted();
      const { task, taskHome } = prepared ?? (await this.#prepareTask(request, key, lease?.root));
      const clean = async () => {
        try {
          if (prepared) await prepared.close();
          else await taskHome.clean();
        } finally {
          lease?.release();
        }
      };
      return { task, taskHome, prepared, lease, clean };
    } catch (error) {
      lease?.release();
      throw error;
    }
  }

  #prepareNext(
    lease: WarmTurn,
    request: DelegateRequest,
    key: string,
    model: string,
    resume: string,
    preceding: ClosedTurn,
  ) {
    // Paired development measurements can run the original cold-helper path in this same build.
    if (process.env.MIXEL_DSH_TIMING === "1" && process.env.MIXEL_DSH_MEASURE_FRESH === "1") return;
    const { cwd, extraReads, denyReads, effort } = request;
    const permissions = request.permissions && {
      mode: request.permissions.mode,
      protectWrites: request.permissions.protectWrites,
    };
    const config = {
      model,
      effort,
      resume,
      sdkEntry: this.#options.sdkEntry,
      questions: Boolean(this.#options.onQuestion),
    };
    const sourceRead = pending<void>();
    const started = lease.standby.start(assistantKey(model, effort, resume), async (signal) => {
      try {
        markDeepSeekTime("standby-start");
        const worker = await lease.connection;
        signal.throwIfAborted();
        const home = await this.#prepareTask(
          { cwd, extraReads, denyReads, permissions, resume },
          key,
          lease.root,
          "standby",
          preceding,
        );
        return prepareAssistant(worker, home, config, signal);
      } finally {
        // The previous leaf may be removed as soon as the independent copy is closed.
        sourceRead.resolve();
      }
    });
    return started ? sourceRead.promise : undefined;
  }

  async #launchTurn(
    task: DeepSeekSandboxTask,
    signal: AbortSignal,
    lease: WarmTurn | undefined,
    prepared?: Awaited<ReturnType<typeof prepareAssistant>>,
  ) {
    if (prepared) {
      markDeepSeekTime("standby-claimed");
      return { launch: prepared.launch, dispose: undefined };
    }
    return this.#startTask(task, signal, lease).catch((error) => {
      if (signal.aborted) return null;
      throw error;
    });
  }

  #startFrame(
    request: DelegateRequest,
    task: DeepSeekSandboxTask,
    model: string,
    provider: DeepSeekProvider,
    bridge?: StudioBridge,
  ) {
    return {
      kind: "start",
      sdkEntry: this.#options.sdkEntry,
      permissionMode: task.access,
      home: task.home,
      cwd: task.cwd,
      model,
      effort: request.effort,
      questions: Boolean(this.#options.onQuestion),
      messagesCli: true,
      token: provider.token,
      baseURL: provider.baseURL,
      resume: request.resume,
      content: turnContent(request, bridge),
    };
  }

  async #run(request: DelegateRequest, signal: AbortSignal, userStop: () => boolean): Promise<DelegateResult> {
    markDeepSeekTime("delegate-start");
    request.steer?.ready(null);
    const options = this.#options;
    const startedAt = Date.now();
    const model = await this.#requestedModel(request);
    const turn = new DeepSeekTurn();
    let bridge: StudioBridge | undefined;

    const partial = (): DelegateResult => ({
      ...partialDelegateResult(this.id, interruption(userStop()), {
        summary: turn.summary,
        turns: turn.turns,
        usage: turn.usage,
        startedAt,
        sessionId: turn.sessionId,
        requestedModel: model,
        cliVersion: DEEPSEEK_HARNESS_VERSION,
        studioToolCalls: bridge?.calls.filter((call) =>
          request.interviewTools?.some((tool) => tool.name === call.name),
        ),
      }),
      billing: "api",
    });
    if (signal.aborted) return partial();
    const key = await this.#connectedKey();
    markDeepSeekTime("runtime-release");
    const context = await this.#turnHome(request, key, model, signal).catch((error) => {
      if (signal.aborted) return null;
      throw error;
    });
    if (!context) return partial();
    const { task, taskHome, prepared, lease, clean } = context;
    markDeepSeekTime("turn-context-ready");
    const { cwd } = task;
    let outcome: DelegateResult | undefined;
    let closeSandbox: (() => Promise<void>) | undefined;
    let provider: DeepSeekProvider | undefined;
    try {
      if (signal.aborted) return partial();
      const granted = bridgeTools(request);
      if (granted.length)
        bridge = await StudioBridge.open({
          cwd,
          tools: granted,
          onCall: (name, args) => answerBridgeCall(name, args, request),
        });
      provider = openDeepSeekProvider(key, model, request.maxTurns, options.providerFetch, prepared?.token);
      markDeepSeekTime("spawn-start");
      const started = await this.#launchTurn(task, signal, lease, prepared);
      if (!started) return partial();
      markDeepSeekTime("spawn-return");
      const { launch, dispose } = started;
      closeSandbox = dispose;
      const startFrame = this.#startFrame(request, task, model, provider, bridge);
      await driveDeepSeekTurn(
        turn,
        launch,
        { request, signal, key, provider, nodePath: options.nodePath, onQuestion: options.onQuestion },
        prepared ? { kind: "execute", content: startFrame.content } : startFrame,
      );
      markDeepSeekTime("delegate-result");
      outcome = partial();
      if (!signal.aborted) {
        const stopReason = turn.stopReason(provider.limited);
        const ok = stopReason === StopReason.Completed;
        outcome = { ...outcome, ok, model, errorText: ok ? undefined : turn.failureText(), stopReason };
      }
      return outcome;
    } finally {
      const published = pending<Awaited<ClosedTurn["published"]>>();
      let sourceRead: Promise<void> | undefined;
      try {
        // driveDeepSeekTurn has observed the old writer's exit. Publication and the next copy
        // can now read it independently; the SDK only opens a copy matching the published hash.
        if (lease && turn.sessionId && outcome?.ok && !signal.aborted)
          sourceRead = this.#prepareNext(lease, request, key, model, turn.sessionId, {
            copyTo: taskHome.copyClosedLog,
            published: published.promise,
          });
        await Promise.all([provider?.close(), bridge?.close(), closeSandbox?.()]);
        markDeepSeekTime("bookmark-save-start");
        const saved = await saveTurn(taskHome, turn.sessionId, outcome, request);
        markDeepSeekTime("bookmark-save-end");
        published.resolve(signal.aborted ? undefined : saved);
      } finally {
        published.resolve(undefined);
        await sourceRead;
        await clean();
      }
    }
  }
}

function turnContent(request: DelegateRequest, bridge?: StudioBridge) {
  return [
    request.system && genexMarked(request.system),
    bridge && genexMarked(bridge.instructions()),
    ...textsAsSent(request),
  ]
    .filter(Boolean)
    .join("\n\n");
}

async function saveTurn(
  home: Awaited<ReturnType<typeof openDeepSeekTaskHome>>,
  id: string | undefined,
  outcome: DelegateResult | undefined,
  request: DelegateRequest,
) {
  if (!id) return;
  try {
    return await home.save(id);
  } catch {
    const message = "Game files are on disk. DeepSeek could not save this turn's native session.";
    if (outcome) {
      outcome.ok = false;
      if (!request.resume) delete outcome.sessionId;
      if (outcome.stopReason === StopReason.Completed) outcome.stopReason = StopReason.Error;
      outcome.errorText = message;
    }
    request.onEvent?.({ type: DelegateEventType.Status, payload: { message } });
  }
}

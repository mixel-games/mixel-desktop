import { createInterface } from "node:readline";
import { randomBytes } from "node:crypto";
import { markDeepSeekTime } from "./deepseek-timing.mjs";
import { deepSeekMessagesBase } from "./deepseek-provider.ts";
import { pending } from "./deepseek-warm-selection.ts";
import type { DeepSeekSandboxTask } from "./deepseek-sandbox-client.ts";
import type { openWarmDeepSeekWorker } from "./deepseek-warm-client.ts";
import type { openDeepSeekTaskHome } from "./deepseek-session-vault.mjs";

type Worker = Awaited<ReturnType<typeof openWarmDeepSeekWorker>>;
type PreparedHome = { task: DeepSeekSandboxTask; taskHome: Awaited<ReturnType<typeof openDeepSeekTaskHome>> };
type AssistantOptions = { model: string; effort?: string; questions: boolean; resume: string; sdkEntry: string };

export async function prepareAssistant(
  worker: Worker,
  home: PreparedHome,
  config: AssistantOptions,
  signal: AbortSignal,
) {
  const { task, taskHome } = home;
  let launch: Awaited<ReturnType<Worker["launch"]>> | undefined;
  try {
    signal.throwIfAborted();
    launch = await worker.launch(task, signal);
    // The idle helper reads only stdin until its verified SDK configuration arrives.
    if (!(await taskHome.acceptPublication())) throw new Error("Prepared DeepSeek bookmark was not committed.");
    signal.throwIfAborted();
    const process = launch;
    const token = randomBytes(32).toString("hex");
    const ready = pending<void>();
    let usable = true;
    const lines = createInterface({ input: process.output, crlfDelay: Infinity });
    const fail = () => {
      usable = false;
      ready.reject(new Error("Prepared DeepSeek assistant unavailable."));
    };
    lines.on("line", (raw) => {
      let frame;
      try {
        frame = JSON.parse(raw);
      } catch {
        fail();
        return;
      }
      switch (frame?.kind) {
        case "relay-ready":
        case "helper-started":
        case "sdk-initialized":
          markDeepSeekTime("standby-" + frame.kind);
          break;
        case "assistant-ready":
          if (frame.id !== config.resume) {
            fail();
            break;
          }
          markDeepSeekTime("standby-session-ready");
          ready.resolve();
          break;
        default:
          fail();
          void process.stop();
          break;
      }
    });
    void process.exited.then(fail, fail);
    process.input.on("error", fail);
    process.input.write(
      JSON.stringify({
        kind: "prepare",
        ...config,
        permissionMode: task.access,
        home: task.home,
        cwd: task.cwd,
        baseURL: deepSeekMessagesBase,
        token,
        messagesCli: true,
      }) + "\n",
    );
    await ready.promise;
    return {
      ...home,
      token,
      launch: process,
      async activate() {
        if (!usable || signal.aborted) return false;
        const current = await taskHome.current().catch(() => false);
        if (!current || !usable || signal.aborted) return false;
        lines.close();
        process.input.off("error", fail);
        return true;
      },
      async close() {
        lines.close();
        try {
          await process.stop();
        } finally {
          await taskHome.clean();
        }
      },
    };
  } catch (error) {
    try {
      await launch?.stop();
    } finally {
      await taskHome.clean();
    }
    throw error;
  }
}

type Assistant = Awaited<ReturnType<typeof prepareAssistant>>;
type Preparation = { key: string; controller: AbortController; ready: Promise<Assistant | undefined> };

/** One single-use, initialized SDK per selected scope. No provider is attached while parked. */
export class StandbyAssistant {
  #entry?: Preparation;
  #closed = false;
  start(key: string, open: (signal: AbortSignal) => Promise<Assistant>) {
    if (this.#closed || this.#entry) return false;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 90_000);
    const ready = open(controller.signal)
      .catch(() => undefined)
      .finally(() => clearTimeout(timer));
    this.#entry = { key, controller, ready };
    return true;
  }
  async take(key: string, signal: AbortSignal) {
    const entry = this.#entry;
    if (!entry) return;
    this.#entry = undefined;
    const cancel = () => entry.controller.abort();
    if (entry.key !== key || signal.aborted) cancel();
    signal.addEventListener("abort", cancel, { once: true });
    try {
      const assistant = await entry.ready;
      if (!assistant) return;
      let accepted = false;
      try {
        accepted = !entry.controller.signal.aborted && (await assistant.activate()) && !signal.aborted;
        if (accepted) return assistant;
      } finally {
        if (!accepted) await assistant.close();
      }
    } finally {
      signal.removeEventListener("abort", cancel);
    }
  }
  async close() {
    this.#closed = true;
    const entry = this.#entry;
    this.#entry = undefined;
    entry?.controller.abort();
    await (await entry?.ready)?.close();
  }
}

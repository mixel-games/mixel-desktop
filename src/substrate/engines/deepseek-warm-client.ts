import { StandbyAssistant } from "./deepseek-standby.ts";
import { pending } from "./deepseek-warm-selection.ts";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { PassThrough, Writable } from "node:stream";
import { spawnDeepSeekWorker, type DeepSeekSandboxTask } from "./deepseek-sandbox-client.ts";
import type { DeepSeekLaunch } from "./deepseek-turn.ts";

export type WarmCommand =
  | { kind: "warm"; task: DeepSeekSandboxTask }
  | { kind: "launch"; id: string; task: DeepSeekSandboxTask }
  | { kind: "input"; id: string; text: string }
  | { kind: "abort"; id: string }
  | { kind: "close" };
export type WarmReply =
  | { kind: "warm-ready" | "released" }
  | { kind: "started"; id: string }
  | { kind: "output" | "errors"; id: string; text: string }
  | { kind: "exit"; id: string; code: number | null };

export async function openWarmDeepSeekWorker(entry: string, task: DeepSeekSandboxTask) {
  const child = spawnDeepSeekWorker(entry);
  const closed = new Promise<void>((resolve) => child.once("close", () => resolve()));
  const send = (message: WarmCommand) => {
    if (child.connected)
      child.send(message, (error) => {
        if (error && child.connected) child.disconnect();
      });
  };
  let released = false;
  child.on("message", (message: WarmReply) => {
    if (message.kind === "released") released = true;
  });
  const close = async () => {
    send({ kind: "close" });
    await closed;
    if (!released) throw new Error("Windows did not confirm release of the DeepSeek sandbox.");
  };
  const ready = pending<void>();
  let active: string | undefined;
  child.once("error", ready.reject);
  const onReady = (message: WarmReply) => {
    if (message.kind === "warm-ready") ready.resolve();
  };
  child.on("message", onReady);
  child.once("close", () => ready.reject(new Error("DeepSeek sandbox prewarm failed.")));
  send({ kind: "warm", task });
  await ready.promise;
  child.off("message", onReady);

  async function launch(
    task: DeepSeekSandboxTask,
    signal: AbortSignal,
  ): Promise<Extract<DeepSeekLaunch, { exited: Promise<number | null> }>> {
    signal.throwIfAborted();
    if (!child.connected || active) throw new Error("DeepSeek sandbox is unavailable.");
    const id = randomUUID();
    active = id;
    const output = new PassThrough();
    const errors = new PassThrough();
    const started = pending<void>();
    const ended = pending<number | null>();
    const stop = () => {
      if (active === id) send({ kind: "abort", id });
      return ended.promise.then(() => {});
    };
    const abort = () => {
      void stop();
    };
    const failed = () => finish(null);
    function finish(code: number | null) {
      child.off("message", receive);
      child.off("close", failed);
      signal.removeEventListener("abort", abort);
      active = undefined;
      output.end();
      errors.end();
      started.reject(new Error("DeepSeek could not launch the sandboxed helper."));
      ended.resolve(code);
    }
    function receive(message: WarmReply) {
      if (!("id" in message) || message.id !== id) return;
      switch (message.kind) {
        case "started":
          started.resolve();
          break;
        case "output":
          output.write(message.text);
          break;
        case "errors":
          errors.write(message.text);
          break;
        case "exit":
          finish(message.code);
          break;
      }
    }
    const input = new Writable({
      write(bytes, _encoding, done) {
        if (active === id) send({ kind: "input", id, text: bytes.toString("utf8") });
        done();
      },
    });
    child.on("message", receive);
    child.once("close", failed);
    signal.addEventListener("abort", abort, { once: true });
    send({ kind: "launch", id, task });
    try {
      await started.promise;
    } catch (error) {
      input.destroy();
      throw error;
    }
    return { output, errors, input, exited: ended.promise, sandboxed: true, stop };
  }
  return { launch, close, closed };
}

/** An exclusive chat directory. Only the fresh per-turn leaf is used as SDK home.
 * Keep the root alive through native bookmark publication, even if the UI changes chat. */
export function selectedDeepSeekHome(
  connection: ReturnType<typeof openWarmDeepSeekWorker>,
  home: string,
  account: string,
  clean: () => Promise<void>,
) {
  const standby = new StandbyAssistant();
  let policy: string | undefined;
  let occupied: ReturnType<typeof pending<void>> | undefined;
  let broken = false;
  void connection
    .then((worker) => worker.closed)
    .then(
      () => {
        broken = true;
      },
      () => {
        broken = true;
      },
    );
  return {
    accepts(signature: string) {
      return !broken && (policy === undefined || policy === signature);
    },
    account,
    claim(signature: string) {
      if (occupied) throw new Error("This DeepSeek chat is already using its sandbox.");
      policy = signature;
      const turn = pending<void>();
      occupied = turn;
      return {
        standby,
        root: path.join(home, "turns"),
        connection,
        release() {
          occupied = undefined;
          turn.resolve();
        },
      };
    },
    async close() {
      await occupied?.promise;
      await standby.close();
      try {
        await (await connection.catch(() => undefined))?.close();
      } finally {
        await clean();
      }
    },
  };
}

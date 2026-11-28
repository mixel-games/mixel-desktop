import { pending } from "./deepseek-warm-selection.ts";
import path from "node:path";
import type { WarmCommand, WarmReply } from "./deepseek-warm-client.ts";
import { stopChild } from "../process-tree.ts";
import { SandboxLaunchError, SandboxUnavailableError } from "../sandbox-unavailable.ts";
import { ProcessSandbox, shellQuote } from "../spawn.ts";
import { mixedPath } from "../windows-sandbox.ts";
import type { DeepSeekSandboxTask } from "./deepseek-sandbox-client.ts";

function stamp(stage: string) {
  if (process.env.MIXEL_DSH_TIMING === "1") process.stderr.write(`[mixel-dsh-worker] ${Date.now()} ${stage}\n`);
}

function sandboxTiming(message: string) {
  const step =
    /^(own entries|own entries passed down|folders above the grants|initialize|srt-win acl grant|srt-win wfp verify): (\d+) ms$/.exec(
      message,
    );
  if (step) stamp(step[1] + " " + step[2]);
}

type SandboxRun = Awaited<ReturnType<ProcessSandbox["spawnLongLived"]>>;

function setupFailure(error: unknown) {
  if (error instanceof SandboxLaunchError) return error.code;
  if (error instanceof SandboxUnavailableError) return error.problem.code;
  return "unavailable";
}

async function pipeRun(run: SandboxRun, closed: Promise<number | null>) {
  run.input.on("error", () => {});
  run.child.stdout?.pipe(process.stdout, { end: false });
  run.child.stderr?.pipe(process.stderr, { end: false });
  process.stdin.pipe(run.input);
  process.send?.("ready");
  try {
    process.exitCode = (await closed) ?? 1;
  } finally {
    process.stdin.unpipe(run.input);
    process.stdin.pause();
    run.input.destroy();
  }
}

function createTaskSandbox(task: DeepSeekSandboxTask, writableRoots: string[]) {
  return ProcessSandbox.create({
    log: process.env.MIXEL_DSH_TIMING === "1" ? sandboxTiming : undefined,
    writableRoots,
    readableRoots: task.readableRoots,
    scratchDir: path.join(task.home, "scratch"),
    trustedRelayNode: task.nodePath,
    secretPaths: task.secretPaths,
    denyWrite: task.denyWrite,
    dataRoot: task.dataRoot,
  });
}

function launchTask(sandbox: ProcessSandbox, task: DeepSeekSandboxTask, writableRoots: string[]) {
  const helper = [task.nodePath, task.helperPath].map((file) => shellQuote(mixedPath(file))).join(" ");
  const command = `printf '%s\\n' '{"kind":"relay-ready"}'; exec ${helper}`;
  return sandbox.spawnLongLived({
    command,
    cwd: task.cwd,
    liveInput: true,
    label: "deepseek-harness",
    policy: {
      allowedDomains: [],
      allowLocalBinding: false,
      allowRead: task.readableRoots,
      allowWrite: writableRoots,
    },
  });
}

// SRT keeps its applied Windows grants per host process. Studio's perpetual game harness must
// not pin the grants of an SDK task or require sharing a parent directory of private task homes.
async function run(task: DeepSeekSandboxTask) {
  let sandbox: ProcessSandbox | undefined;
  let run: SandboxRun | undefined;
  let closed: Promise<number | null> | undefined;
  let stopped = false;
  let stage = "grant";
  const stop = () => {
    stopped = true;
    if (run) void stopChild(run.child);
  };
  const onMessage = (message: unknown) => {
    if (message === "stop") stop();
  };
  process.on("message", onMessage);
  process.once("disconnect", stop);
  try {
    const writableRoots = task.access === "read-only" ? [task.home] : [task.cwd, task.home];
    stamp("sandbox-create");
    sandbox = await createTaskSandbox(task, writableRoots);
    stamp("sandbox-created");
    if (stopped) return;
    stage = "launch";
    run = await launchTask(sandbox, task, writableRoots);
    stamp("sandbox-launched");
    const child = run.child;
    closed = new Promise<number | null>((resolve, reject) => {
      child.once("close", resolve);
      child.once("error", reject);
    });
    void closed.catch(() => {});
    if (!run.sandboxed || stopped || !process.connected) {
      await stopChild(child);
      await closed;
      return;
    }
    await pipeRun(run, closed);
    stamp("helper-exit");
  } catch (error) {
    const reason = setupFailure(error);
    if (process.connected) process.send?.(`failed: ${stage} ${reason}`, () => {});
    process.exitCode = 1;
  } finally {
    if (run) {
      await stopChild(run.child);
      await closed?.catch(() => {});
    }
    process.removeListener("message", onMessage);
    process.removeListener("disconnect", stop);
    try {
      stamp("dispose-start");
      await sandbox?.dispose({ releaseWorkerEntries: true });
    } finally {
      stamp("dispose-end");
      if (process.connected) process.disconnect();
    }
  }
}

type WarmJob = { id: string; abort: AbortController; input?: SandboxRun["input"] };
const send = (message: WarmReply) => {
  if (process.connected) process.send?.(message, () => {});
};
async function pipeWarmHelper(run: SandboxRun, job: WarmJob) {
  const child = run.child;
  const exited = new Promise<number | null>((resolve, reject) => {
    child.once("close", resolve);
    child.once("error", reject);
  });
  const stop = () => {
    void stopChild(child);
  };
  job.abort.signal.addEventListener("abort", stop, { once: true });
  try {
    if (!run.sandboxed || job.abort.signal.aborted) stop();
    else {
      job.input = run.input;
      run.input.on("error", () => {});
      child.stdout?.setEncoding("utf8").on("data", (text: string) => send({ kind: "output", id: job.id, text }));
      child.stderr?.setEncoding("utf8").on("data", (text: string) => send({ kind: "errors", id: job.id, text }));
      stamp("warm-helper-launched");
      send({ kind: "started", id: job.id });
    }
    return await exited;
  } finally {
    job.abort.signal.removeEventListener("abort", stop);
    run.input.destroy();
  }
}

async function releaseWarmSandbox(bound?: ProcessSandbox, anchor?: ProcessSandbox) {
  // Keep the control channel referenced through asynchronous Windows ACL cleanup.
  process.channel?.ref();
  stamp("warm-release-start");
  await bound?.dispose({ settleWorkerTurn: true });
  stamp("warm-scope-released");
  await anchor?.dispose({ releaseWorkerEntries: true });
  stamp("warm-released");
  if (process.connected) await new Promise<void>((resolve) => process.send?.({ kind: "released" }, () => resolve()));
}

/** The idle member owns only the verified runtime and one empty, private scratch leaf.
 * Each helper receives its own freshly validated task home and policy. The Windows grant
 * session stays up until selection changes, so its large unchanged runtime ACL is reused. */
async function serve(selection: DeepSeekSandboxTask) {
  const done = pending<void>();
  let closing = false;
  let bound: ProcessSandbox | undefined;
  let signature: string | undefined;
  const turns = path.join(selection.home, "turns");
  let current: WarmJob | undefined;
  async function bind(task: DeepSeekSandboxTask) {
    if (
      task.cwd !== selection.cwd ||
      task.access !== selection.access ||
      task.nodePath !== selection.nodePath ||
      task.helperPath !== selection.helperPath ||
      task.dataRoot !== selection.dataRoot ||
      path.dirname(task.home) !== turns
    )
      throw new Error("DeepSeek selection changed.");
    const scope = JSON.stringify([task.readableRoots, task.secretPaths, task.denyWrite]);
    if (bound && signature !== scope) throw new Error("DeepSeek permissions changed.");
    if (!bound) {
      // Bind the actual turn's complete host-validated policy. Subsequent fresh SDK homes
      // fall inside this chat's own turns directory and need no Windows regrant.
      const roots = task.access === "read-only" ? [turns] : [task.cwd, turns];
      bound = await createTaskSandbox({ ...task, home: selection.home }, roots);
      signature = scope;
      stamp("warm-scope-bound");
    }
  }
  async function execute(task: DeepSeekSandboxTask, job: NonNullable<typeof current>) {
    let member: ProcessSandbox | undefined;
    let code: number | null = null;
    try {
      await bind(task);
      const writable = task.access === "read-only" ? [task.home] : [task.cwd, task.home];
      member = await createTaskSandbox(task, writable);
      job.abort.signal.throwIfAborted();
      const run = await launchTask(member, task, writable);
      code = await pipeWarmHelper(run, job);
    } finally {
      try {
        if (member) await member.dispose({ settleWorkerTurn: true });
      } catch {
        code = null;
        closing = true;
      }
      current = undefined;
      send({ kind: "exit", id: job.id, code });
      if (closing) done.resolve();
    }
  }
  function handle(msg: WarmCommand) {
    switch (msg.kind) {
      case "close":
        closing = true;
        if (!current) done.resolve();
        break;
      case "launch": {
        if (closing || current) {
          send({ kind: "exit", id: msg.id, code: null });
          return;
        }
        const job = { id: msg.id, abort: new AbortController() };
        current = job;
        void execute(msg.task, job).catch(() => {});
        break;
      }
      case "abort":
        if (current?.id === msg.id) current.abort.abort();
        break;
      case "input":
        if (current?.id === msg.id) current.input?.write(msg.text);
        break;
    }
  }
  const disconnected = () => {
    current?.abort.abort();
    handle({ kind: "close" });
  };
  process.on("message", handle);
  process.once("disconnect", disconnected);
  let anchor: ProcessSandbox | undefined;
  try {
    stamp("warm-start");
    anchor = await createTaskSandbox(selection, [path.join(selection.home, "scratch")]);
    stamp("warm-ready");
    send({ kind: "warm-ready" });
    await done.promise;
  } finally {
    try {
      await releaseWarmSandbox(bound, anchor);
    } finally {
      process.off("message", handle);
      process.off("disconnect", disconnected);
      if (process.connected) process.disconnect();
    }
  }
}

if (process.platform !== "win32" || !process.send) process.exitCode = 1;
else
  process.once("message", (task: DeepSeekSandboxTask | { kind: "warm"; task: DeepSeekSandboxTask }) => {
    void ("kind" in task ? serve(task.task) : run(task)).catch(() => {
      process.exitCode = 1;
    });
  });

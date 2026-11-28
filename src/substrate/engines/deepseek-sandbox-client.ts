import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import path from "node:path";
import { childEnv, windowsBaseEnv } from "../child-env.ts";
import { stopChild } from "../process-tree.ts";
import { NEWGAMES_SRT_EXECUTABLE } from "../windows-srt-executable.ts";

/** Private host IPC. The worker can start only this build's SDK helper in a fresh SRT session. */
export interface DeepSeekSandboxTask {
  cwd: string;
  access?: "read-only" | "workspace-write" | "danger-full-access";
  home: string;
  dataRoot?: string;
  nodePath: string;
  helperPath: string;
  readableRoots: string[];
  denyWrite: string[];
  secretPaths: string[];
}

export function spawnDeepSeekWorker(entry: string) {
  if (!path.isAbsolute(entry)) throw new Error("Missing Studio DeepSeek worker.");
  const approvedBroker = process.env[NEWGAMES_SRT_EXECUTABLE];
  const child = spawn(process.execPath, [entry], {
    // The module may live inside app.asar, which Windows cannot use as a process working folder.
    cwd: path.dirname(process.execPath),
    stdio: ["pipe", "pipe", "pipe", "ipc"],
    windowsHide: true,
    env: {
      ...childEnv(process.env, { base: "sandbox" }),
      ...windowsBaseEnv(process.env),
      ELECTRON_RUN_AS_NODE: "1",
      ...(process.env.MIXEL_DSH_TIMING === "1" ? { MIXEL_DSH_TIMING: "1" } : {}),
      ...(approvedBroker ? { [NEWGAMES_SRT_EXECUTABLE]: approvedBroker } : {}),
    },
  });
  if (process.env.MIXEL_DSH_TIMING === "1" && child.stderr) {
    createInterface({ input: child.stderr }).on("line", (line) => {
      if (/^\[mixel-dsh-worker\] \d{13} [a-z -]{1,48}(?: \d+)?$/.test(line)) process.stderr.write(line + "\n");
    });
  }
  return child;
}

export async function startDeepSeekSandboxWorker(entry: string, task: DeepSeekSandboxTask, signal: AbortSignal) {
  signal.throwIfAborted();
  const child = spawnDeepSeekWorker(entry);
  const closed = new Promise<void>((resolve) => child.once("close", () => resolve()));
  const stop = async () => {
    if (child.connected) child.send?.("stop", () => {});
    const fallback = setTimeout(() => void stopChild(child), 12000);
    try {
      await closed;
    } finally {
      clearTimeout(fallback);
    }
  };
  const abort = () => {
    void stop();
  };
  signal.addEventListener("abort", abort, { once: true });
  try {
    await new Promise<void>((resolve, reject) => {
      child.once("error", reject);
      child.once("close", () => reject(new Error("The Studio DeepSeek sandbox worker exited during setup.")));
      child.once("message", (reply) => {
        if (reply === "ready") return resolve();
        const reason =
          typeof reply === "string" && /^failed: (grant|launch) [a-z-]{1,40}$/.test(reply) ? reply : "setup failed";
        reject(new Error(`Windows could not start the DeepSeek sandbox (${reason}).`));
      });
      child.send?.(task, (error) => {
        if (error) reject(error);
      });
      if (signal.aborted) abort();
    });
    if (!child.stdin) throw new Error("The Studio DeepSeek worker has no input channel.");
    return { child, input: child.stdin, sandboxed: true, stop };
  } catch (error) {
    await stop();
    throw error;
  } finally {
    signal.removeEventListener("abort", abort);
  }
}

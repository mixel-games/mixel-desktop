import { execFile } from "node:child_process";
import path from "node:path";
import { readFile } from "node:fs/promises";
import { Worker } from "node:worker_threads";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { windowsBaseEnv } from "../child-env.ts";
import { verifierNodeName, verifyDeepSeekNode } from "./deepseek-runtime-cache.mjs";
import { markDeepSeekTime } from "./deepseek-timing.mjs";

const run = promisify(execFile);

// Both the executable and entry belong to Studio. The directory being checked supplies only data.
const verifier = fileURLToPath(new URL("./deepseek-runtime-verifier.mjs", import.meta.url));

export async function deepSeekProcessDigest(resources: string, directory: string): Promise<string> {
  markDeepSeekTime("verifier-start");
  const node = path.join(resources, verifierNodeName);
  await verifyDeepSeekNode(node);
  const { stdout } = await run(node, ["--no-addons", verifier, directory], {
    cwd: path.dirname(verifier),
    windowsHide: true,
    env: windowsBaseEnv(process.env),
    maxBuffer: 4096,
  });
  return stdout.trimEnd();
}

/** The signed/package-owned host supplies both the expected digest and the standalone verifier.
 * No executable or JavaScript is loaded from the installed SDK while checking it. */
export async function verifyInstalledDeepSeek(directory: string, host = path.dirname(verifier)) {
  const expected = (await readFile(path.join(host, "deepseek-installed.sha256"), "utf8")).trim();
  if (!/^[0-9a-f]{64}$/.test(expected)) throw new Error("Invalid installed DeepSeek digest.");
  const code = await readFile(path.join(host, "deepseek-runtime-verifier.mjs"));
  const worker = new Worker(new URL("data:text/javascript;base64," + code.toString("base64")), {
    argv: ["deepseek-runtime-verifier", directory],
    execArgv: [],
    env: windowsBaseEnv(process.env),
    stdout: true,
    stderr: true,
  });
  let result = "";
  worker.stdout.setEncoding("utf8").on("data", (chunk: string) => {
    result += chunk;
  });
  worker.stderr.resume();
  const status = await new Promise<number>((resolve, reject) => {
    worker.once("error", reject);
    worker.once("exit", resolve);
  });
  if (status !== 0 || result !== expected)
    throw new Error("Installed DeepSeek runtime does not match this Studio build.");
}

import { createHash } from "node:crypto";
import { mkdir, realpath } from "node:fs/promises";
import path from "node:path";
import { atomicWriteJson, readJsonIfExists } from "../../substrate/fsx.ts";

type Binding = { accountId: string; thread: string; directory: string; model: string };
type Session = { home: string; scope: string; resume?: string };
const busy = new Set<string>();
const sessionId = /^session-[0-9a-f]{32}$/;

/** The SDK owns the transcript and atomic vault revisions. Studio owns only the
 * bookmark. Never use a supplier token or an ephemeral relay URL as its identity. */
export async function runMixelHarnessSession<T extends {ok: boolean; sessionId?: string}>(
  engineHomes: string, binding: Binding, delegate: (session: Session) => Promise<T>,
): Promise<T> {
  const cwd = await realpath(binding.directory);
  const identity = process.platform === "win32" ? cwd.toLowerCase() : cwd;
  const scope = createHash("sha256").update(JSON.stringify([
    "mixel-dsh-v1", binding.accountId, binding.thread, identity, binding.model,
  ])).digest("hex");
  // The native vault already partitions by key scope and the canonical project.
  const home = path.join(engineHomes, "mixel");
  const file = path.join(home, scope + ".json");
  if (busy.has(file)) throw Error("当前工程的上一轮修改仍在进行。");
  busy.add(file);
  try {
    await mkdir(home, {recursive:true, mode:0o700});
    if (path.relative(await realpath(engineHomes), await realpath(home)) !== path.basename(home))
      throw Error("无法安全地读取当前工程的会话。");
    const saved = await readJsonIfExists<unknown>(file);
    const resume = typeof saved === "string" && sessionId.test(saved) ? saved : undefined;
    const result = await delegate({home, scope, resume});
    if (result.ok && result.sessionId && sessionId.test(result.sessionId)) await atomicWriteJson(file, result.sessionId);
    return result;
  } finally { busy.delete(file); }
}

// Runs under Studio's pinned standalone Node inside the game's ProcessSandbox.
import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { createInterface } from "node:readline";
import { pathToFileURL } from "node:url";

const input = createInterface({ input: process.stdin, crlfDelay: Infinity });
const pending = new Map();
let harness;
let started = false;
let stopping = false;
let execute;
let admitted = false;
const send = (frame) => process.stdout.write(JSON.stringify(frame) + "\n");
send({ kind: "helper-started" });

function ask(kind, params, signal) {
  if (!admitted || stopping || signal?.aborted)
    return Promise.resolve(kind === "question" ? { cancelled: true } : { outcome: "cancelled" });
  const id = randomUUID();
  return new Promise((resolve) => {
    const cancel = () => {
      send({ kind: "withdraw", id });
      settle(kind === "question" ? { cancelled: true } : { outcome: "cancelled" });
    };
    const settle = (value) => {
      pending.delete(id);
      signal?.removeEventListener("abort", cancel);
      resolve(value);
    };
    pending.set(id, { settle, cancel });
    signal?.addEventListener("abort", cancel, { once: true });
    send({ kind, id, params });
  });
}

async function stop() {
  stopping = true;
  execute?.(null);
  for (const entry of pending.values()) entry.cancel();
  await harness?.close();
}

async function setupWindowsFilesystem(config) {
  if (
    process.platform !== "win32" ||
    !config.messagesCli ||
    (config.permissionMode ?? "workspace-write") !== "workspace-write"
  )
    return undefined;
  const plugin = pathToFileURL(path.join(path.dirname(config.sdkEntry), "windows-fs-plugin.mjs")).href;
  const patch = path.join(config.home, ".studio-fs-" + randomUUID() + ".yml");
  const overlay = [
    "- id: fs-observation-policy",
    "  disabled: false",
    "- id: fs-sandbox",
    "  disabled: true",
    "- insert:",
    "    - id: studio-windows-fs",
    "      name: " + JSON.stringify(plugin),
    "",
  ].join("\n");
  await writeFile(patch, overlay, { flag: "wx" });
  return [patch];
}

function requireCompatibleNode() {
  const [major, minor, patch] = process.versions.node.split(".").map(Number);
  if (
    !(
      (major === 24 && (minor > 22 || (minor === 22 && patch >= 3))) ||
      (major === 26 && (minor > 13 || (minor === 13 && patch >= 1))) ||
      major > 26
    )
  ) {
    throw new Error("DeepSeek Harness requires Node ^24.22.3 or >=26.13.1.");
  }
}

async function waitForInput(id) {
  if (stopping) return null;
  const input = new Promise((resolve) => {
    execute = resolve;
  });
  send({ kind: "assistant-ready", id });
  try {
    return await input;
  } finally {
    execute = undefined;
  }
}

async function run(config) {
  requireCompatibleNode();
  const { DeepSeekHarness, mixelDshVersion } = await import(pathToFileURL(config.sdkEntry).href);
  if (mixelDshVersion !== "0.2.3-alpha.2") throw new Error("The bundled DeepSeek SDK/CLI version is incompatible.");
  if (stopping) return;
  const env = { ...process.env, DEEPSEEK_API_KEY: config.token, DEEPSEEK_BASE_URL: config.baseURL };
  // A relay may itself use Electron-as-Node; DSH always spawns with this standalone Node.
  delete env.ELECTRON_RUN_AS_NODE;
  // Home and runtime selection belong to the host. The SDK process never needs the user's DSH desktop profile.
  env.HOME = env.USERPROFILE = config.home;
  env.DSH_HOME = config.home;
  const mode = config.permissionMode ?? "workspace-write";
  if (!["read-only", "workspace-write", "danger-full-access"].includes(mode)) throw new Error("Unknown game access.");
  env.DSH_PERMISSION_MODE = mode;
  env.PATH = `${path.dirname(process.execPath)}${path.delimiter}${env.PATH || ""}`;
  harness = new DeepSeekHarness({
    profile: "sdk",
    cwd: config.cwd,
    processCwd: path.dirname(config.sdkEntry),
    dshHome: config.home,
    patches: await setupWindowsFilesystem(config),
    ...(config.messagesCli ? { dshBin: path.join(path.dirname(config.sdkEntry), "messages-cli.mjs") } : {}),
    provider: "deepseek-official",
    model: config.model,
    env,
    approvalRequests: true,
    initializeTimeoutMs: 90_000,
    ...(config.effort ? { reasoningEffort: config.effort } : {}),
    ...(config.questions ? { onUserQuestion: (params, context) => ask("question", params, context.signal) } : {}),
  });
  harness.client.start();
  harness.client.onRequest((method, params) => {
    if (config.messagesCli && method === "mixel/messages") return ask("messages", params);
    if (method !== "approval/request") throw new Error("Unsupported DeepSeek SDK request.");
    return ask("approval", params);
  });
  await harness.start();
  send({ kind: "sdk-initialized" });
  const session = config.resume
    ? await harness.resumeSession(config.resume, { permissionMode: mode })
    : harness.session();
  // This creates a fresh session before its bookmark is reported, and validates the origin on restore.
  const cwd = await session.getWorkingDirectory();
  if (path.relative(config.cwd, cwd) !== "")
    throw new Error("The saved DeepSeek session belongs to another working directory.");
  const content = config.kind === "prepare" ? await waitForInput(session.id) : config.content;
  if (stopping || content === null) return;
  admitted = true;
  send({ kind: "session", id: session.id });
  const result = await session.run(content, {
    onNotification: (event) => publishSessionEvent(session.id, event),
  });
  await harness.client.request("session/wait", { sessionId: session.id });
  await harness.close();
  if (!stopping) send({ kind: "done", reason: result.finishReason, text: result.finalResponse });
}

function publishSessionEvent(sessionId, { method, params }) {
  if (method !== "session.event" || params.sessionId !== sessionId) return;
  const { type, data } = params.event;
  if (type === "assistant/message") {
    const text = data.message.content
      .filter((block) => block.type === "text")
      .map((block) => block.text)
      .join("");
    if (text) send({ kind: "text", text });
    if (data.usage) send({ kind: "usage", usage: data.usage });
  }
  if (type === "tool/call") send({ kind: "tool", name: data.name });
  if (type === "turn/end")
    send({
      kind: "turn",
      reason: data.reason.kind,
      code: data.reason.error?.code,
      message: data.reason.error?.message?.slice(0, 1000),
    });
}

function fail(error) {
  // An upstream response may carry provider input. Return only one bounded diagnostic, with run tokens redacted by the host.
  if (!stopping)
    send({
      kind: "error",
      text: String(error?.message || "DeepSeek runtime failed")
        .split(/\r?\nstderr tail:/i)[0]
        .slice(0, 1200),
    });
  process.exitCode = 1;
}

input.on("line", (line) => {
  let frame;
  try {
    frame = JSON.parse(line);
  } catch {
    return;
  }
  if ((frame.kind === "start" || frame.kind === "prepare") && !started) {
    started = true;
    admitted = frame.kind === "start";
    void run(frame)
      .catch(fail)
      .finally(async () => {
        try {
          await stop();
        } catch {
          process.exitCode = 1;
        }
        input.close();
        process.stdin.destroy();
      });
  } else if (frame.kind === "execute" && typeof frame.content === "string" && !stopping) {
    execute?.(frame.content);
  } else if (frame.kind === "reply") {
    pending.get(frame.id)?.settle(frame.value);
  } else if (frame.kind === "stop") {
    void stop().catch(fail);
  }
});
input.on("close", () => void stop().catch(fail));

import assert from "node:assert/strict";
import { selectedDeepSeekHome } from "../../src/substrate/engines/deepseek-warm-client.ts";
import { WarmDeepSeekSelection, pending } from "../../src/substrate/engines/deepseek-warm-selection.ts";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";
import { describe, it } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { DeepSeekHarnessEngine } from "../../src/substrate/engines/deepseek-harness.ts";
import { openDeepSeekProvider } from "../../src/substrate/engines/deepseek-provider.ts";

const helper = fileURLToPath(new URL("../../src/substrate/engines/deepseek-harness-helper.mjs", import.meta.url));
const installed = fileURLToPath(
  new URL("../../scripts/dsh-windows-x64/node_modules/@deepseek-ai/dsh-sdk-client/lib/index.js", import.meta.url),
);
const sdkStub = `
import {readFile, writeFile} from "node:fs/promises";
import {join} from "node:path";
export const mixelDshVersion = "0.2.3-alpha.2";
export class DeepSeekHarness {
  constructor(options) {
    this.options = options;
    this.closed = false;
    this.pending = new Promise(resolve => this.release = resolve);
    this.client = {start(){},onRequest: cb => this.ask = cb,request: async (method) => {
      if (method !== "session/wait") throw new Error("wrong wait");
      await writeFile(join(options.dshHome,"waited"),"yes");
    }};
  }
  async start(){}
  async close(){this.closed=true;this.release();}
  async resumeSession(id, preset) {
    if (preset.permissionMode !== "workspace-write" || await readFile(join(this.options.dshHome,"bookmark"),"utf8") !== id) throw new Error("missing saved session");
    return this.session(id);
  }
  session(id = "session-owned") {
    const opts=this.options;
    return {id, getWorkingDirectory: async () => {await writeFile(join(opts.dshHome,"bookmark"),id); return opts.cwd;},
      run: async (text,{onNotification}) => {
        if (text === "wait for stop") {await this.pending; throw new Error("stopped");}
        const auth=await this.ask("approval/request",{sessionId:id,toolName:"edit_file",reason:"test edit"});
        const answer=await opts.onUserQuestion({sessionId:id,questions:[]},{signal:new AbortController().signal});
        const report=auth.outcome+" "+String(answer.cancelled);
        onNotification({method:"session.event",params:{sessionId:id,event:{type:"assistant/message",data:{message:{content:[{type:"text",text:report}]}}}}});
        return {sessionId:id,finalResponse:report,finishReason:"completed"};
      }};
  }
}`;

describe("DeepSeek desktop execution", () => {
  it("starts and restores the official SDK profile with a local state-only command", {
    skip: !existsSync(installed),
    timeout: 125_000,
  }, async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "mixel-dsh-native-"));
    const sdkEntry = path.join(root, "sdk.mjs"),
      home = path.join(root, "home"),
      cwd = path.join(root, "游戏 folder");
    await Promise.all([mkdir(home), mkdir(cwd)]);
    await writeFile(
      sdkEntry,
      `export {DeepSeekHarness} from ${JSON.stringify(pathToFileURL(installed).href)};export const mixelDshVersion="0.2.3-alpha.2";`,
    );
    const call = async (resume?: string) => {
      const child = spawn(process.execPath, [helper], {
        cwd,
        stdio: "pipe",
        windowsHide: true,
        env: {
          SystemRoot: process.env.SystemRoot,
          WINDIR: process.env.WINDIR,
          PATH: process.env.PATH,
          HOME: home,
          USERPROFILE: home,
          TEMP: root,
          TMP: root,
          TMPDIR: root,
          LOCALAPPDATA: home,
          APPDATA: home,
        },
      });
      const done = once(child, "close");
      child.stdin.write(
        JSON.stringify({
          kind: "start",
          sdkEntry,
          cwd,
          home,
          resume,
          model: "deepseek-flash",
          baseURL: "http://127.0.0.1:1",
          token: "test-only",
          content: "/permission workspace-write",
        }) + "\n",
      );
      const frames = [];
      child.stderr.resume();
      try {
        for await (const line of createInterface({ input: child.stdout })) frames.push(JSON.parse(line));
        const [code] = await done;
        assert.equal(code, 0, JSON.stringify(frames));
        assert.equal(frames.at(-1)?.kind, "done", JSON.stringify(frames));
        return frames.find(({ kind }) => kind === "session")?.id;
      } finally {
        if (child.exitCode === null && child.signalCode === null) child.kill();
      }
    };
    try {
      const session = await call();
      assert.equal(typeof session, "string");
      assert.equal(await call(session), session);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("reports missing assets, configured models and separate account scopes without starting inference", async (test) => {
    let key: string | null = null;
    const stage = await mkdtemp(path.join(os.tmpdir(), "dsh-status-"));
    test.after(() => rm(stage, { recursive: true, force: true }));
    const sdkEntry = path.join(stage, "sdk.mjs");
    await writeFile(sdkEntry, "");
    await writeFile(
      path.join(stage, "versions.json"),
      JSON.stringify({ sdk: "0.2.3-alpha.2", harness: "0.2.3-alpha.2" }),
    );
    const options = {
      engineHome: os.tmpdir(),
      protectedPaths: [],
      nodePath: process.execPath,
      helperPath: helper,
      sdkEntry,
      apiKey: () => key,
    };
    const engine = new DeepSeekHarnessEngine(options);
    assert.equal((await engine.status()).code, "needs_login");
    assert.equal(await engine.sessionScope(), null);
    key = "fixture-A";
    const scope = await engine.sessionScope();
    assert.equal((await engine.status()).code, "ready");
    key = "fixture-B";
    assert.notEqual(await engine.sessionScope(), scope);
    assert.deepEqual(
      (await engine.models()).map(({ id }) => id),
      ["deepseek-flash", "deepseek-v4-pro"],
    );
    assert.equal(
      (await new DeepSeekHarnessEngine({ ...options, sdkEntry: helper + ".missing" }).status()).code,
      "not_installed",
    );
    const stopped = await engine.delegate({ cwd: os.tmpdir(), prompt: "stop", signal: AbortSignal.abort() });
    assert.equal(stopped.stopReason, "stopped");
    assert.equal(stopped.billing, "api");
    assert.equal(stopped.sessionId, undefined);
    await writeFile(
      path.join(stage, "versions.json"),
      JSON.stringify({ sdk: "0.2.3-alpha.1", harness: "0.2.3-alpha.2" }),
    );
    assert.equal((await engine.status()).code, "error");
  });

  it("only sends the real key to the fixed Messages endpoint and selected model within a turn", async () => {
    let sent = 0;
    const relay = await openDeepSeekProvider("host-key", "deepseek-flash", 1, async (url, options) => {
      assert.equal(String(url), "https://api.deepseek.com/anthropic/v1/messages");
      assert.equal(new Headers(options?.headers).get("x-api-key"), "host-key");
      assert.equal(new Headers(options?.headers).get("authorization"), null);
      sent++;
      return new Response("stream", { headers: { "content-type": "text/event-stream" } });
    });
    const id = "998079c2-b6fe-45c0-a23a-ab3d60c5896c";
    const post = (route: string, model: string, token = relay.token) =>
      relay.handle({
        op: "open",
        id,
        route,
        token,
        headers: { authorization: "ignored" },
        body: JSON.stringify({ model, messages: [] }),
      });
    try {
      assert.equal((await post("/v1/files", "deepseek-flash")).status, 400);
      assert.equal((await post("/v1/messages", "deepseek-flash", "incorrect")).status, 403);
      assert.equal((await post("/v1/messages", "deepseek-v4-pro")).status, 400);
      assert.equal((await post("/v1/messages", "deepseek-flash")).status, 200);
      const chunk = await relay.handle({ op: "read", id, token: relay.token });
      assert.equal(Buffer.from(String(chunk.data), "base64").toString(), "stream");
      assert.deepEqual(await relay.handle({ op: "read", id, token: relay.token }), { end: true });
      assert.equal((await post("/v1/messages", "deepseek-flash")).status, 429);
      assert.equal(relay.limited, true);
      assert.equal(sent, 1);
    } finally {
      await relay.close();
    }
  });

  it("drives the Node helper through approval denial, question dismissal, resume, drain and stop", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "mixel-dsh-"));
    const sdkEntry = path.join(dir, "fixture-sdk.mjs");
    const cwd = path.join(dir, "游戏 folder");
    await mkdir(cwd);
    await writeFile(sdkEntry, sdkStub);
    const run = async (content: string, resume?: string) => {
      const child = spawn(process.execPath, [helper], { stdio: "pipe", cwd, windowsHide: true });
      const done = once(child, "close");
      const frames = [];
      const send = (frame: unknown) => child.stdin.write(JSON.stringify(frame) + "\n");
      try {
        send({ kind: "start", sdkEntry, home: dir, cwd, content, resume, questions: true });
        for await (const line of createInterface({ input: child.stdout })) {
          const frame = JSON.parse(line);
          frames.push(frame);
          if (frame.kind === "approval") send({ kind: "reply", id: frame.id, value: { outcome: "rejected" } });
          if (frame.kind === "question") send({ kind: "reply", id: frame.id, value: { cancelled: true } });
          if (content === "wait for stop" && frame.kind === "session") send({ kind: "stop" });
        }
        const [code] = await done;
        return { frames, code };
      } finally {
        if (child.exitCode === null && child.signalCode === null) child.kill();
      }
    };
    try {
      const first = await run("one");
      assert.equal(first.code, 0);
      assert.deepEqual(
        first.frames.map(({ kind }) => kind),
        ["helper-started", "sdk-initialized", "session", "approval", "question", "text", "done"],
      );
      assert.equal(first.frames.at(-1)?.text, "rejected true");
      assert.equal(await readFile(path.join(dir, "waited"), "utf8"), "yes");
      const resumed = await run("two", first.frames.find(({ kind }) => kind === "session")?.id);
      assert.equal(resumed.frames.find(({ kind }) => kind === "session")?.id, "session-owned");
      const missing = await run("two", "another-id");
      assert.deepEqual(
        missing.frames.map(({ kind }) => kind),
        ["helper-started", "sdk-initialized", "error"],
      );
      const stopped = await run("wait for stop", "session-owned");
      assert.deepEqual(
        stopped.frames.map(({ kind }) => kind),
        ["helper-started", "sdk-initialized", "session"],
      );
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

it("prepares a session without running user input, then uses that same live helper exactly once", async (t) => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "dsh-standby-"));
  const sdkEntry = path.join(dir, "sdk.mjs");
  await writeFile(sdkEntry, sdkStub);
  const child = spawn(process.execPath, [helper], { cwd: dir, stdio: "pipe", windowsHide: true });
  const closed = once(child, "close");
  t.after(async () => {
    child.kill();
    await closed;
    await rm(dir, { recursive: true, force: true });
  });
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  const next = async () => JSON.parse((await lines.next()).value!);
  const send = (frame: unknown) => child.stdin.write(JSON.stringify(frame) + "\n");
  assert.equal((await next()).kind, "helper-started");
  send({
    kind: "prepare",
    sdkEntry,
    cwd: dir,
    home: dir,
    token: "local",
    baseURL: "http://127.0.0.1:1",
    questions: true,
  });
  const timeout = setTimeout(() => child.kill(), 3000);
  t.after(() => clearTimeout(timeout));
  assert.equal((await next()).kind, "sdk-initialized");
  assert.equal((await next()).kind, "assistant-ready");
  assert.equal(existsSync(path.join(dir, "waited")), false);
  send({ kind: "execute", content: "test" });
  assert.equal((await next()).kind, "session");
  const approval = await next();
  assert.equal(approval.kind, "approval");
  send({ kind: "reply", id: approval.id, value: { outcome: "rejected" } });
  const question = await next();
  assert.equal(question.kind, "question");
  send({ kind: "reply", id: question.id, value: { cancelled: true } });
  assert.equal((await next()).kind, "text");
  assert.equal((await next()).kind, "done");
  assert.equal((await closed)[0], 0);
});

it("joins one verified prewarm, closes it before changing scopes, and drops a failed prewarm", async () => {
  const selection = new WarmDeepSeekSelection<{ close(): Promise<void> }>();
  const stages: string[] = [];
  let release!: () => void;
  const first = new Promise<void>((resolve) => {
    release = resolve;
  });
  const open = async (key: string) => {
    stages.push("start " + key);
    if (key === "edit") await first;
    if (key === "broken") throw new Error("verification failed");
    return {
      close: async () => {
        stages.push("close " + key);
      },
    };
  };
  await selection.select("edit", () => open("edit"));
  const ready = selection.get("edit");
  await selection.select("edit", () => open("duplicate"));
  assert.equal(selection.get("edit"), ready);
  const switching = selection.select("view", () => open("view"));
  assert.equal(selection.get("edit"), undefined);
  release();
  await switching;
  await selection.get("view");
  assert.deepEqual(stages, ["start edit", "close edit", "start view"]);
  await selection.select(null);
  assert.equal(selection.get("view"), undefined);
  await selection.select("broken", () => open("broken"));
  await assert.rejects(selection.get("broken")!, /verification failed/);
  await selection.select("broken", () => open("retry"));
  await selection.get("broken");
  await selection.select(null);
  assert.deepEqual(stages.slice(-4), ["close view", "start broken", "start retry", "close retry"]);
});

it("holds the private home through bookmark publication and refuses changed tool grants", async () => {
  const disconnected = pending<void>();
  const steps: string[] = [];
  const connection = Promise.resolve({
    closed: disconnected.promise,
    async close() {
      steps.push("release Windows grants");
      disconnected.resolve();
    },
    async launch(): Promise<never> {
      throw new Error("unexpected helper");
    },
  });
  const selected = selectedDeepSeekHome(connection, "private", "account", async () => {
    steps.push("remove directory");
  });
  const turn = selected.claim("workspace scope");
  assert.equal(selected.accepts("workspace scope"), true);
  assert.equal(selected.accepts("other grants"), false);
  assert.throws(() => selected.claim("workspace scope"), /already using/);
  assert.equal(turn.root, path.join("private", "turns"));
  const retiring = selected.close();
  await Promise.resolve();
  assert.deepEqual(steps, []);
  turn.release();
  await retiring;
  assert.deepEqual(steps, ["release Windows grants", "remove directory"]);
});
